require('dotenv').config();

const express = require('express');
const cors = require('cors');
const path = require('path');
const rateLimit = require('express-rate-limit');
const { initDB, getDB } = require('./db/database');
const {
  ALLOWED_ORIGINS, isProduction, isTest, NODE_ENV,
  USING_SERVICE_ROLE_KEY, LOCAL_DB
} = require('./config');
const authRoutes = require('./routes/auth');
const gameRoutes = require('./routes/game');
const leaderboardRoutes = require('./routes/leaderboard');
const adminRoutes = require('./routes/admin');
const authMiddleware = require('./middleware/auth');
const securityHeaders = require('./middleware/securityHeaders');
const { purgeInactiveUsers } = require('./lib/inactivity');
const Assets = require('./lib/assets');

const app = express();
const PORT = process.env.PORT || 3000;

// On Vercel the app is invoked as a serverless function: there is no port to
// listen on, and exiting the process on a startup hiccup turns every request —
// static pages included — into FUNCTION_INVOCATION_FAILED.
const IS_SERVERLESS = Boolean(process.env.VERCEL);

// Behind Vercel/any reverse proxy every request arrives from the proxy IP. Without
// this, express-rate-limit buckets the whole planet into a single counter: one busy
// user locks everyone out, and per-IP limits mean nothing. '1' = trust one hop only
// (trusting every hop would let clients spoof X-Forwarded-For to dodge the limits).
app.set('trust proxy', 1);
app.disable('x-powered-by');

const apiLimiter = rateLimit({ windowMs: 60 * 1000, max: 120, standardHeaders: true, legacyHeaders: false });
const staticLimiter = rateLimit({ windowMs: 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false });

// Same-origin by default; set ALLOWED_ORIGINS to opt specific front-ends in.
const corsOptions = {
  origin(origin, callback) {
    if (!origin) return callback(null, true); // same-origin / native clients
    if (ALLOWED_ORIGINS.includes(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  maxAge: 600
};

app.use(securityHeaders);
app.use(cors(corsOptions));

// Cap request bodies: every endpoint here takes a handful of small fields, and an
// unbounded parser is a cheap way to exhaust memory.
app.use(express.json({ limit: '16kb' }));

// Malformed JSON / oversized bodies should answer in the API's own shape.
app.use((err, req, res, next) => {
  if (err && (err.type === 'entity.parse.failed' || err.type === 'entity.too.large' || err instanceof SyntaxError)) {
    return res.status(400).json({ success: false, error: 'Richiesta non valida' });
  }
  return next(err);
});

// The service worker must always be re-checked, or a stale one could pin an
// old version of the game on players' phones.
app.get('/sw.js', staticLimiter, (req, res) => {
  res.setHeader('Cache-Control', 'no-cache');
  res.type('application/javascript').sendFile(path.join(__dirname, 'public', 'sw.js'));
});
// Vercel runs this whole app as one function, so every page, script and font
// would be a billable invocation (Hobby: 1M/month — one viral reel away from a
// paused site). s-maxage lets Vercel's CDN answer repeat requests itself; a new
// deployment purges that cache, and browsers still revalidate (max-age=0).
const CDN_CACHE_PAGES = 'public, max-age=0, s-maxage=300, stale-while-revalidate=60';
const CDN_CACHE_ASSETS = 'public, max-age=0, s-maxage=86400, stale-while-revalidate=3600';
function cdnCache(res, filePath) {
  res.setHeader('Cache-Control', /\.html?$/i.test(filePath) ? CDN_CACHE_PAGES : CDN_CACHE_ASSETS);
}
function sendPublic(res, file) {
  const filePath = path.join(__dirname, 'public', file);
  cdnCache(res, filePath);
  res.sendFile(filePath);
}

// The game page with its scripts and styles joined into two versioned files
// (lib/assets.js). `?nobundle` serves the plain page, one file per script.
const ASSET_IMMUTABLE = 'public, max-age=31536000, s-maxage=31536000, immutable';
function sendGamePage(req, res, next) {
  if ('nobundle' in req.query) return next();
  try {
    res.setHeader('Cache-Control', CDN_CACHE_PAGES);
    res.type('html').send(Assets.get().page);
  } catch (err) {
    // never leave players without the game: fall back to one file per script
    console.error('[assets] bundle failed, serving the plain page:', err && err.message);
    res.removeHeader('Cache-Control');
    next();
  }
}
app.get(['/', '/index.html'], staticLimiter, sendGamePage);
app.get('/v/:version/app.:ext(js|css)', staticLimiter, (req, res, next) => {
  try {
    const a = Assets.get();
    // An old page asking for an old version gets today's files: fine to use,
    // but never cached for long under the old name.
    res.setHeader('Cache-Control', req.params.version === Assets.VERSION ? ASSET_IMMUTABLE : CDN_CACHE_PAGES);
    res.type(req.params.ext === 'js' ? 'application/javascript' : 'text/css');
    res.send(req.params.ext === 'js' ? a.js : a.css);
  } catch (err) { next(err); }
});

app.use(staticLimiter, express.static(path.join(__dirname, 'public'), { setHeaders: cdnCache }));

// Public auth routes (stricter authLimiter applied within the router)
app.use('/api/auth', apiLimiter, authRoutes);

// Protected game routes
app.use('/api/game', apiLimiter, authMiddleware, gameRoutes);

// Public leaderboard routes
app.use('/api/leaderboard', apiLimiter, leaderboardRoutes);

// Owner-only admin panel (routes/admin.js): 404 for everyone else
app.use('/api/admin', apiLimiter, authMiddleware, adminRoutes);

// The newest columns in db/schema.sql: if selecting them fails, the SQL script
// has not been re-run on this database yet.
const SCHEMA_PROBE_COLUMNS = 'token_version, failed_logins, locked_until, terms_version, terms_accepted_at, run_id, run_started_at, bonus_wheel_spins, upgrade_tokens, badges, event_claims, season_streak, season_streak_last, season_streak_life_used, season_streak_cycles, campaign, last_seen_at, is_guest, last_run, profile_style, banned_at, banned_reason, old_nickname, rename_pending, loadouts';

// Deployment diagnostics. Deliberately says whether things work, never why in
// detail and never a secret — the reasons go to the server logs.
app.get('/api/health', apiLimiter, async (req, res) => {
  // 'denied' vs 'unreachable' is the difference between a permissions mistake
  // (the lockdown SQL applied while still on the anon key) and a dead network.
  let status = 'unreachable';
  let hint = null;
  // 'current' once db/schema.sql has been re-run after the last column addition
  let schema = 'unknown';
  try {
    const { error } = await getDB().from('users').select('id').limit(1);
    if (!error) {
      status = 'ok';
      const { error: colErr } = await getDB().from('users').select(SCHEMA_PROBE_COLUMNS).limit(1);
      // and the newest tables (Sfida del giorno, share links, Raid Lunare, admin log)
      let tblErr = colErr;
      const tables = { daily_runs: 'id', challenges: 'code', challenge_entries: 'id', raid_weeks: 'week', raid_hits: 'id', admin_log: 'id', user_abilities: 'mastery_xp', user_skins: 'stars' };
      for (const [t, col] of Object.entries(tables)) {
        if (tblErr) break;
        ({ error: tblErr } = await getDB().from(t).select(col).limit(1));
      }
      schema = colErr || tblErr ? 'outdated' : 'current';
      // Daily cron hits this route: delete accounts unused for 24 months
      // (privacy notice §6). Throttled inside, and a no-op if the schema is old.
      if (schema === 'current') await purgeInactiveUsers(getDB());
    } else {
      console.error('[health] database check failed:', error.message);
      const denied = /permission denied|not authorized|unauthorized|JWT|row-level security|42501|401|403/i
        .test(`${error.message} ${error.code || ''}`);
      if (denied) {
        status = 'denied';
        hint = USING_SERVICE_ROLE_KEY
          ? 'Service-role key rejected — check SUPABASE_SERVICE_ROLE_KEY and the project URL.'
          : 'The anon key is blocked (db/schema.sql locks the database). Set SUPABASE_SERVICE_ROLE_KEY and redeploy.';
      }
    }
  } catch (err) {
    console.error('[health] database check threw:', err && err.message);
  }

  res.json({
    success: true,
    data: {
      env: NODE_ENV,
      serverless: IS_SERVERLESS,
      database: {
        status,
        reachable: status === 'ok',
        key: LOCAL_DB ? 'local' : USING_SERVICE_ROLE_KEY ? 'service_role' : 'anon',
        schema,
        hint
      }
      // (a weak JWT secret is only logged at boot: saying so publicly would
      // invite an offline brute force of the signing key)
    }
  });
});

// Unknown API paths must not fall through to the SPA shell
app.use('/api', (req, res) => {
  res.status(404).json({ success: false, error: 'Non trovato' });
});

// Public pages with clean URLs: account deletion for players who cannot sign in,
// plus the privacy notice and terms of service linked from the game.
const PUBLIC_PAGES = {
  '/delete-account': 'delete-account.html',
  '/privacy': 'privacy.html',
  '/termini': 'termini.html',
  '/en/privacy': 'en/privacy.html',
  '/en/terms': 'en/terms.html',
  '/en/delete-account': 'en/delete-account.html'
};
// RFC 9116 vulnerability-disclosure contact (express.static skips dot-folders).
app.get('/.well-known/security.txt', staticLimiter, (req, res) => {
  res.type('text/plain');
  sendPublic(res, 'security.txt');
});
for (const [route, file] of Object.entries(PUBLIC_PAGES)) {
  app.get(route, staticLimiter, (req, res) => {
    sendPublic(res, file);
  });
}

// SPA fallback
app.get('*', staticLimiter, sendGamePage, (req, res) => {
  sendPublic(res, 'index.html');
});

// Last-resort handler: log the real error, return a generic one.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[unhandled]', err && (err.stack || err.message || err));
  if (res.headersSent) return;
  res.status(500).json({ success: false, error: 'Qualcosa è andato storto. Riprova.' });
});

// Tests import the routers directly; don't bind a port under Jest.
if (!isTest) {
  initDB()
    .then(() => {
      if (IS_SERVERLESS) return; // nothing to listen on
      app.listen(PORT, () => {
        console.log(`LUNABIT server running on port ${PORT} (${isProduction ? 'production' : 'development'})`);
      });
    })
    .catch(err => {
      console.error('Failed to initialise database:', err.message);
      // Locally a dead database means a broken dev setup, so fail fast. On
      // serverless the app must stay up: static pages keep working and
      // /api/health reports the problem instead of a blank 500.
      if (!IS_SERVERLESS) process.exit(1);
    });
}

module.exports = app;
