const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { getDB } = require('../db/database');
const { JWT_SECRET } = require('../config');
const { containsProfanity } = require('../middleware/profanityFilter');
const { fail } = require('../lib/respond');
const authMiddleware = require('../middleware/auth');
const { generateRecoveryCode, hashRecoveryCode, verifyRecoveryCode } = require('../lib/recoveryCode');
const { signSession, tokenVersionMatches, TERMS_VERSION } = require('../lib/session');
const { touchLastSeen } = require('../lib/inactivity');
const { isAdminId, BANNED_MESSAGE } = require('../lib/admin');
const { randomBytes } = require('crypto');

const router = express.Router();

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 30, standardHeaders: true, legacyHeaders: false });
const deletionLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false });
router.use(authLimiter);

// Nicknames are rendered in the leaderboard and profile, so keep them to a charset
// that can't carry markup. Also blocks look-alike padding with control characters.
const NICKNAME_PATTERN = /^[A-Za-z0-9 ._-]{3,20}$/;

// bcrypt only reads the first 72 bytes; longer input is pointless, and hashing
// megabyte-long strings is an easy way to burn server CPU.
const MAX_PASSWORD_LENGTH = 72;
const MIN_PASSWORD_LENGTH = 8;

// Per-account lockout on top of the per-IP limit: an attacker rotating IPs still
// gets only MAX_FAILED_LOGINS guesses per LOCK_MS. The recovery code unlocks early.
const MAX_FAILED_LOGINS = 10;
const LOCK_MS = 15 * 60 * 1000;
const LOCKED_MESSAGE = 'Troppi tentativi sbagliati: account bloccato per 15 minuti. ' +
  'Riprova più tardi oppure usa PASSWORD DIMENTICATA con il codice di recupero.';

function isLocked(user, now = Date.now()) {
  return !!(user && user.locked_until && new Date(user.locked_until).getTime() > now);
}

function passwordProblem(password) {
  if (!isNonEmptyString(password)) return 'Password richiesta';
  if (password.length < MIN_PASSWORD_LENGTH) return 'La password deve avere almeno 8 caratteri';
  if (password.length > MAX_PASSWORD_LENGTH) return `La password può avere al massimo ${MAX_PASSWORD_LENGTH} caratteri`;
  return null;
}

// Used to spend the same time on a wrong nickname as on a wrong password, so the
// response time can't be used to enumerate registered accounts.
const DUMMY_HASH = '$2a$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy';

function isNonEmptyString(v) {
  return typeof v === 'string' && v.length > 0;
}

function isUniqueViolation(err) {
  const code = err && err.code;
  const message = (err && err.message) || '';
  return code === '23505' || /duplicate key|already exists/i.test(message);
}

// Also used by the admin panel to rename a player. Returns a message or null.
function nicknameProblem(nickname) {
  if (!isNonEmptyString(nickname)) return 'Nickname richiesto';
  if (nickname.length < 3 || nickname.length > 20) return 'Il nickname deve avere da 3 a 20 caratteri';
  if (!NICKNAME_PATTERN.test(nickname)) return 'Il nickname può contenere solo lettere, numeri, spazi e . _ -';
  if (containsProfanity(nickname)) return 'Il nickname contiene parole non consentite';
  // "Ospite-12345" is how guests are listed: nobody may pick a name like it
  if (GUEST_NICK_PATTERN.test(nickname)) return 'I nickname "Ospite-..." sono riservati: scegline un altro';
  return null;
}

// ── Renamed by the admin ─────────────────────────────────────────────────────
// The admin panel can change a player's nickname, and the player has no way to
// learn the new one while signed out. So the name before the rename stays a
// key to the account: users.old_nickname (lower case, reserved for nobody
// else), and users.rename_pending tells the game to show the new name once.

// Finds an account by its nickname, or by the name it had before an admin rename
async function findAccount(supabase, nickname, cols) {
  const { data: user, error } = await supabase.from('users').select(cols).eq('nickname', nickname).maybeSingle();
  if (error) throw new Error(error.message);
  if (user) return user;
  const { data: renamed, error: oldErr } = await supabase.from('users').select(cols)
    .eq('old_nickname', String(nickname).toLowerCase()).maybeSingle();
  if (oldErr) throw new Error(oldErr.message);
  return renamed || null;
}

// True when `nickname` is still the old name of a renamed account (other than `exceptId`)
async function nicknameReserved(supabase, nickname, exceptId = null) {
  const { data, error } = await supabase.from('users').select('id')
    .eq('old_nickname', String(nickname).toLowerCase()).maybeSingle();
  if (error) throw new Error(error.message);
  return !!data && String(data.id) !== String(exceptId);
}

// The one-time "your nickname was changed" notice: returns the new name and
// clears the flag (best effort: never blocks a sign-in)
async function takeRenameNotice(supabase, user) {
  if (!user || !user.rename_pending) return null;
  try {
    await supabase.from('users').update({ rename_pending: false }).eq('id', user.id);
  } catch (e) {
    console.warn('[auth] rename notice not cleared:', e && e.message);
  }
  return user.nickname;
}

const TERMS_REQUIRED = 'Conferma di avere almeno 14 anni (o il permesso di un genitore) e di accettare i Termini';

// Shared by /register and /claim-guest. Returns an error message or null.
function credentialsProblem(nickname, password) {
  // Type checks first: a non-string here would flow straight into a DB filter.
  if (!isNonEmptyString(nickname) || !isNonEmptyString(password)) return 'Nickname e password richiesti';
  const bad = nicknameProblem(nickname);
  if (bad) return bad;
  if (password.length < MIN_PASSWORD_LENGTH) return 'La password deve avere almeno 8 caratteri';
  if (password.length > MAX_PASSWORD_LENGTH) return `La password può avere al massimo ${MAX_PASSWORD_LENGTH} caratteri`;
  return null;
}

const GUEST_NICK_PATTERN = /^ospite[-_ .]?\d*$/i;

router.post('/register', async (req, res) => {
  try {
    const { nickname, password, acceptTerms } = req.body || {};

    const problem = credentialsProblem(nickname, password);
    if (problem) return res.json({ success: false, error: problem });
    // The registration checkbox: age (14+, or a parent's permission — Italian
    // age of digital consent, art. 2-quinquies D.Lgs. 196/2003) and the terms.
    // Recorded with terms_version/terms_accepted_at below.
    if (acceptTerms !== true) return res.json({ success: false, error: TERMS_REQUIRED });

    const supabase = getDB();

    const { data: existing } = await supabase
      .from('users')
      .select('id')
      .eq('nickname', nickname)
      .maybeSingle();

    if (existing || await nicknameReserved(supabase, nickname)) {
      return res.json({ success: false, error: 'Nickname già in uso' });
    }

    const hash = await bcrypt.hash(password, 10);

    // Issued once, shown once, stored only as a hash
    const recoveryCode = generateRecoveryCode();
    const recoveryHash = await hashRecoveryCode(recoveryCode);

    const { data: newUser, error: insertErr } = await supabase
      .from('users')
      .insert({
        nickname, password_hash: hash, recovery_hash: recoveryHash,
        // Ticked on the registration form (acceptTerms above)
        terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString()
      })
      .select('id')
      .single();

    if (insertErr) {
      // Covers the case-insensitive unique index (see db/schema.sql) and the race
      // between the check above and this insert.
      if (isUniqueViolation(insertErr)) {
        return res.json({ success: false, error: 'Nickname già in uso' });
      }
      throw new Error(insertErr.message);
    }

    const token = signSession({ id: newUser.id, nickname, token_version: 0 });
    res.json({ success: true, data: { token, nickname, recoveryCode } });
  } catch (err) {
    return fail(res, err, 'auth/register');
  }
});

// ── Guest accounts ("GIOCA SUBITO") ─────────────────────────────────────────
// A real account row with a random "Ospite-12345" nickname and a random
// password nobody knows: every game route works unchanged, the progress is
// kept on the server, and /claim-guest later turns the same row into a normal
// account (nickname + password), so nothing has to be moved. Guests are left
// out of the public leaderboards and deleted after 30 days unused.
const guestLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });

function randomGuestNickname() {
  return `Ospite-${10000 + (randomBytes(4).readUInt32BE(0) % 90000)}`;
}

router.post('/guest', guestLimiter, async (req, res) => {
  try {
    // The GIOCA SUBITO button says that playing accepts the terms (14+)
    if ((req.body || {}).acceptTerms !== true) return res.json({ success: false, error: TERMS_REQUIRED });
    const supabase = getDB();
    // Unusable on purpose: a guest signs in with the token, never a password
    const hash = await bcrypt.hash(randomBytes(32).toString('hex'), 10);
    const now = new Date().toISOString();
    for (let attempt = 0; attempt < 6; attempt++) {
      const nickname = randomGuestNickname();
      const { data: user, error } = await supabase.from('users')
        .insert({ nickname, password_hash: hash, is_guest: true, terms_version: TERMS_VERSION, terms_accepted_at: now })
        .select('id').single();
      if (error) {
        if (isUniqueViolation(error)) continue;
        throw new Error(error.message);
      }
      const token = signSession({ id: user.id, nickname, token_version: 0, is_guest: true });
      return res.json({ success: true, data: { token, nickname, guest: true } });
    }
    return res.json({ success: false, error: 'Riprova tra un attimo' });
  } catch (err) {
    return fail(res, err, 'auth/guest');
  }
});

// Tables that copy the nickname next to the user id (leaderboards, boards)
const NICKNAME_COPIES = ['scores', 'daily_runs', 'challenges', 'challenge_entries', 'raid_hits'];

// SALVA I PROGRESSI: the guest picks a nickname and a password; same account
router.post('/claim-guest', authMiddleware, async (req, res) => {
  try {
    const { nickname, password, acceptTerms } = req.body || {};
    const problem = credentialsProblem(nickname, password);
    if (problem) return res.json({ success: false, error: problem });
    if (acceptTerms !== true) return res.json({ success: false, error: TERMS_REQUIRED });

    const supabase = getDB();
    const { data: user, error } = await supabase.from('users')
      .select('id, is_guest, token_version').eq('id', req.user.userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!user) return res.status(401).json({ success: false, error: 'Account non trovato.' });
    if (!user.is_guest) return res.json({ success: false, error: 'Questo account è già registrato.' });

    const { data: taken } = await supabase.from('users').select('id').eq('nickname', nickname).maybeSingle();
    if (taken || await nicknameReserved(supabase, nickname)) return res.json({ success: false, error: 'Nickname già in uso' });

    const recoveryCode = generateRecoveryCode();
    const tokenVersion = (user.token_version || 0) + 1;
    const { data: claimed, error: upErr } = await supabase.from('users')
      .update({
        nickname,
        password_hash: await bcrypt.hash(password, 10),
        recovery_hash: await hashRecoveryCode(recoveryCode),
        is_guest: false,
        token_version: tokenVersion,
        terms_version: TERMS_VERSION,
        terms_accepted_at: new Date().toISOString()
      })
      .eq('id', user.id).eq('is_guest', true)
      .select('id');
    if (upErr) {
      if (isUniqueViolation(upErr)) return res.json({ success: false, error: 'Nickname già in uso' });
      throw new Error(upErr.message);
    }
    if (!claimed || claimed.length !== 1) return res.json({ success: false, error: 'Questo account è già registrato.' });

    // Copies of the old "Ospite-..." name: best effort, the account is already saved
    for (const table of NICKNAME_COPIES) {
      try {
        const { error: copyErr } = await supabase.from(table).update({ nickname }).eq('user_id', user.id);
        if (copyErr) console.warn(`[auth/claim-guest] ${table} nickname not updated:`, copyErr.message);
      } catch (e) {
        console.warn(`[auth/claim-guest] ${table} nickname not updated:`, e && e.message);
      }
    }

    const token = signSession({ id: user.id, nickname, token_version: tokenVersion });
    return res.json({ success: true, data: { token, nickname, recoveryCode } });
  } catch (err) {
    return fail(res, err, 'auth/claim-guest');
  }
});

// A guest has no password: deleting the account only needs the confirmation
router.delete('/guest', authMiddleware, async (req, res) => {
  try {
    if ((req.body || {}).confirmation !== 'ELIMINA') {
      return res.status(400).json({ success: false, error: 'Conferma la cancellazione.' });
    }
    const { data: deleted, error } = await getDB().from('users')
      .delete().eq('id', req.user.userId).eq('is_guest', true).select('id');
    if (error) throw new Error(error.message);
    if (!deleted || deleted.length !== 1) {
      return res.status(409).json({ success: false, error: 'Questo account non è un ospite: usa ELIMINA ACCOUNT con la password.' });
    }
    return res.json({ success: true });
  } catch (err) {
    return fail(res, err, 'auth/delete-guest');
  }
});

router.post('/login', async (req, res) => {
  try {
    const { nickname, password } = req.body || {};
    if (!isNonEmptyString(nickname) || !isNonEmptyString(password)) {
      return res.json({ success: false, error: 'Nickname e password richiesti' });
    }
    if (nickname.length > 20 || password.length > MAX_PASSWORD_LENGTH) {
      return res.json({ success: false, error: 'Nickname o password non validi' });
    }

    const supabase = getDB();

    // The current nickname, or the one before an admin rename
    const user = await findAccount(supabase, nickname,
      'id, nickname, password_hash, recovery_hash, token_version, failed_logins, locked_until, banned_at, rename_pending');

    // Always run a comparison so unknown and known nicknames take the same time.
    const valid = await bcrypt.compare(password, (user && user.password_hash) || DUMMY_HASH);

    // Checked after the comparison (same timing), and even for a correct password:
    // a lock that a right guess could lift would not slow a brute force down.
    if (isLocked(user)) {
      return res.json({ success: false, error: LOCKED_MESSAGE });
    }

    if (!user || !valid) {
      if (user) {
        const failed = (user.failed_logins || 0) + 1;
        const patch = failed >= MAX_FAILED_LOGINS
          ? { failed_logins: 0, locked_until: new Date(Date.now() + LOCK_MS).toISOString() }
          : { failed_logins: failed };
        // Bookkeeping must never turn a wrong password into a server error
        try {
          const { error: lockErr } = await supabase.from('users').update(patch).eq('id', user.id);
          if (lockErr) console.warn('[auth/login] failed-login counter not saved:', lockErr.message);
        } catch (e) {
          console.warn('[auth/login] failed-login counter not saved:', e && e.message);
        }
      }
      return res.json({ success: false, error: 'Nickname o password non validi' });
    }
    if (user.banned_at) return res.json({ success: false, error: BANNED_MESSAGE });

    if (user.failed_logins || user.locked_until) {
      try {
        await supabase.from('users').update({ failed_logins: 0, locked_until: null }).eq('id', user.id);
      } catch (e) {
        console.warn('[auth/login] failed-login counter not reset:', e && e.message);
      }
    }

    await touchLastSeen(supabase, user.id);

    // Accounts that predate recovery codes get one on their next login. This must
    // never block a login, so any failure here is swallowed.
    let recoveryCode = null;
    if (!user.recovery_hash) {
      try {
        const code = generateRecoveryCode();
        const { error } = await supabase
          .from('users')
          .update({ recovery_hash: await hashRecoveryCode(code) })
          .eq('id', user.id);
        if (!error) recoveryCode = code;
      } catch (e) {
        recoveryCode = null;
      }
    }

    const token = signSession(user);
    const renamedTo = await takeRenameNotice(supabase, user);
    res.json({ success: true, data: { token, nickname: user.nickname, recoveryCode, renamedTo } });
  } catch (err) {
    return fail(res, err, 'auth/login');
  }
});

// Forgotten password: prove ownership with the recovery code, set a new password.
// The used code is replaced immediately, so it works exactly once.
router.post('/recover', async (req, res) => {
  try {
    const { nickname, code, newPassword } = req.body || {};
    if (!isNonEmptyString(nickname) || !isNonEmptyString(code) || !isNonEmptyString(newPassword)) {
      return res.json({ success: false, error: 'Nickname, codice e nuova password sono richiesti' });
    }
    if (newPassword.length < MIN_PASSWORD_LENGTH) {
      return res.json({ success: false, error: 'La password deve avere almeno 8 caratteri' });
    }
    if (newPassword.length > MAX_PASSWORD_LENGTH) {
      return res.json({ success: false, error: `La password può avere al massimo ${MAX_PASSWORD_LENGTH} caratteri` });
    }

    const supabase = getDB();
    const user = await findAccount(supabase, nickname, 'id, nickname, recovery_hash, token_version, banned_at');

    // Always compare, so an unknown nickname costs the same as a wrong code, and
    // the message never reveals which of the two was wrong.
    const valid = await verifyRecoveryCode(code, (user && user.recovery_hash) || DUMMY_HASH);
    if (!user || !user.recovery_hash || !valid) {
      return res.json({ success: false, error: 'Nickname o codice di recupero non valido' });
    }
    if (user.banned_at) return res.json({ success: false, error: BANNED_MESSAGE });

    const nextCode = generateRecoveryCode();
    // A reset also signs out every other session (whoever had the old password
    // loses access) and lifts a login lockout.
    const tokenVersion = (user.token_version || 0) + 1;
    const { error: updateErr } = await supabase
      .from('users')
      .update({
        password_hash: await bcrypt.hash(newPassword, 10),
        recovery_hash: await hashRecoveryCode(nextCode),
        token_version: tokenVersion,
        failed_logins: 0,
        locked_until: null
      })
      .eq('id', user.id);
    if (updateErr) throw new Error(updateErr.message);

    const token = signSession({ ...user, token_version: tokenVersion });
    res.json({ success: true, data: { token, nickname: user.nickname, recoveryCode: nextCode } });
  } catch (err) {
    return fail(res, err, 'auth/recover');
  }
});

// Public account deletion for players who no longer have an active session.
// The recovery code is the account-ownership proof because accounts do not collect email.
router.post('/account/delete-request', deletionLimiter, async (req, res) => {
  try {
    const { nickname, code, confirmation } = req.body || {};
    if (!isNonEmptyString(nickname) || nickname.length > 20 ||
        !isNonEmptyString(code) || code.length > 40 || confirmation !== 'ELIMINA') {
      return res.status(400).json({
        success: false,
        error: 'Inserisci nickname, codice di recupero e conferma ELIMINA.'
      });
    }

    const supabase = getDB();
    const user = await findAccount(supabase, nickname, 'id, recovery_hash');

    // Compare against a dummy bcrypt hash even when the nickname is unknown.
    const valid = await verifyRecoveryCode(code, (user && user.recovery_hash) || DUMMY_HASH);
    if (!user || !user.recovery_hash || !valid) {
      return res.status(400).json({
        success: false,
        error: 'Dati non validi o impossibili da verificare. Controlla e riprova.'
      });
    }

    // Match the exact recovery hash too, preventing deletion if credentials changed
    // between verification and deletion. Foreign keys cascade related game data.
    const { data: deleted, error: deleteError } = await supabase.from('users')
      .delete()
      .eq('id', user.id)
      .eq('recovery_hash', user.recovery_hash)
      .select('id');
    if (deleteError) throw new Error(deleteError.message);
    if (!deleted || deleted.length !== 1) {
      return res.status(409).json({
        success: false,
        error: 'Non è stato possibile completare la cancellazione. Riprova.'
      });
    }
    return res.json({ success: true, message: 'Account eliminato.' });
  } catch (err) {
    return fail(res, err, 'auth/delete-account-public');
  }
});

router.get('/me', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) return res.json({ success: false, error: 'Accesso richiesto' });

    const token = authHeader.split(' ')[1];
    let decoded;
    try { decoded = jwt.verify(token, JWT_SECRET); } catch (e) {
      return res.json({ success: false, error: 'Sessione non valida' });
    }

    const supabase = getDB();

    const { data: user, error } = await supabase
      .from('users')
      .select('id, nickname, coins, gems, games_played, max_score, max_wave, created_at, token_version, terms_version, is_guest, banned_at, rename_pending')
      .eq('id', decoded.userId)
      .maybeSingle();

    if (error) throw new Error(error.message);
    if (!user) return res.json({ success: false, error: 'Utente non trovato' });
    if (!tokenVersionMatches(decoded, user)) return res.json({ success: false, error: 'Sessione non valida' });
    if (user.banned_at) return res.json({ success: false, error: BANNED_MESSAGE, banned: true });
    await touchLastSeen(supabase, user.id);

    const { token_version: _tv, terms_version: termsVersion, is_guest: isGuest, banned_at: _b, rename_pending: _rp, ...profile } = user;
    const data = { ...profile, guest: !!isGuest, termsOutdated: termsVersion !== TERMS_VERSION };
    // renamed by the admin while signed in: tell the player once
    const renamedTo = await takeRenameNotice(supabase, user);
    if (renamedTo) data.renamedTo = renamedTo;
    // only the owner's account (ADMIN_USER_ID) ever sees the admin panel
    if (isAdminId(user.id)) data.admin = true;
    // A guest's token is the only key to the account: renew it on every start
    if (isGuest) data.token = signSession(user);
    res.json({ success: true, data });
  } catch (err) {
    // the database, not the session, failed: the client keeps the account
    // (a guest would lose it for good) and offers offline play
    console.error('[auth/me]', err && err.message);
    res.status(503).json({ success: false, error: 'Server non raggiungibile', unavailable: true });
  }
});

// Change password from inside the game. Signs out every other session (a thief
// holding an old token loses it) and hands this device a fresh token.
router.post('/change-password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!isNonEmptyString(currentPassword) || currentPassword.length > MAX_PASSWORD_LENGTH) {
      return res.json({ success: false, error: 'Inserisci la password attuale' });
    }
    const problem = passwordProblem(newPassword);
    if (problem) return res.json({ success: false, error: problem });
    if (newPassword === currentPassword) {
      return res.json({ success: false, error: 'La nuova password deve essere diversa da quella attuale' });
    }

    const supabase = getDB();
    const { data: user, error } = await supabase.from('users')
      .select('id, nickname, password_hash, token_version')
      .eq('id', req.user.userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!user) return res.status(401).json({ success: false, error: 'Account non trovato.' });
    if (!await bcrypt.compare(currentPassword, user.password_hash)) {
      return res.json({ success: false, error: 'Password attuale non corretta' });
    }

    const tokenVersion = (user.token_version || 0) + 1;
    const { error: updateErr } = await supabase.from('users')
      .update({ password_hash: await bcrypt.hash(newPassword, 10), token_version: tokenVersion })
      .eq('id', user.id);
    if (updateErr) throw new Error(updateErr.message);

    return res.json({ success: true, data: { token: signSession({ ...user, token_version: tokenVersion }) } });
  } catch (err) {
    return fail(res, err, 'auth/change-password');
  }
});

// "Esci da tutti i dispositivi": invalidates every token issued so far, then
// keeps this device signed in with a new one.
router.post('/logout-all', authMiddleware, async (req, res) => {
  try {
    const supabase = getDB();
    const { data: user, error } = await supabase.from('users')
      .select('id, nickname, token_version')
      .eq('id', req.user.userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!user) return res.status(401).json({ success: false, error: 'Account non trovato.' });

    const tokenVersion = (user.token_version || 0) + 1;
    const { error: updateErr } = await supabase.from('users')
      .update({ token_version: tokenVersion }).eq('id', user.id);
    if (updateErr) throw new Error(updateErr.message);

    return res.json({ success: true, data: { token: signSession({ ...user, token_version: tokenVersion }) } });
  } catch (err) {
    return fail(res, err, 'auth/logout-all');
  }
});

// Records that a returning player accepted the current privacy notice and terms.
router.post('/accept-terms', authMiddleware, async (req, res) => {
  try {
    const { version } = req.body || {};
    if (version !== TERMS_VERSION) {
      return res.json({ success: false, error: 'Versione dei termini non valida. Ricarica la pagina.' });
    }
    const { error } = await getDB().from('users')
      .update({ terms_version: TERMS_VERSION, terms_accepted_at: new Date().toISOString() })
      .eq('id', req.user.userId);
    if (error) throw new Error(error.message);
    return res.json({ success: true });
  } catch (err) {
    return fail(res, err, 'auth/accept-terms');
  }
});

// GDPR access / portability (art. 15 and 20): everything stored about the player,
// as JSON. Credential hashes are left out: they are not useful to the player and
// would only help an attacker who got hold of the file.
const EXPORT_TABLES = [
  'user_abilities', 'user_skins', 'achievements', 'scores', 'user_season_pass',
  'user_mission_progress', 'challenges', 'challenge_entries', 'raid_hits'
];
const EXPORT_HIDDEN_USER_FIELDS = ['password_hash', 'recovery_hash', 'run_id'];
const exportLimiter = rateLimit({ windowMs: 60 * 60 * 1000, max: 10, standardHeaders: true, legacyHeaders: false });

router.get('/account/export', exportLimiter, authMiddleware, async (req, res) => {
  try {
    const supabase = getDB();
    const userId = req.user.userId;
    const { data: user, error } = await supabase.from('users').select('*').eq('id', userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!user) return res.status(401).json({ success: false, error: 'Account non trovato.' });
    for (const field of EXPORT_HIDDEN_USER_FIELDS) delete user[field];

    const tables = {};
    for (const table of EXPORT_TABLES) {
      const { data, error: tableError } = await supabase.from(table).select('*').eq('user_id', userId);
      if (tableError) throw new Error(tableError.message);
      tables[table] = data || [];
    }
    // Sfida del giorno, without the internal run id
    const { data: daily, error: dailyError } = await supabase.from('daily_runs')
      .select('day, score, wave, kills, started_at, finished_at, reward_claimed').eq('user_id', userId);
    if (dailyError) throw new Error(dailyError.message);
    tables.daily_runs = daily || [];

    res.setHeader('Content-Disposition', 'attachment; filename="lunabit-dati.json"');
    return res.json({
      success: true,
      data: { exportedAt: new Date().toISOString(), account: user, ...tables }
    });
  } catch (err) {
    return fail(res, err, 'auth/account-export');
  }
});

// schema.sql cascades this deletion to the player's progress and scores.
router.delete('/account', authMiddleware, async (req, res) => {
  try {
    const { password, confirmation } = req.body || {};
    if (confirmation !== 'ELIMINA' || !isNonEmptyString(password) || password.length > MAX_PASSWORD_LENGTH) {
      return res.status(400).json({ success: false, error: 'Inserisci la password e conferma la cancellazione.' });
    }
    const supabase = getDB();
    const { data: user, error } = await supabase.from('users')
      .select('id, password_hash').eq('id', req.user.userId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!user) return res.status(401).json({ success: false, error: 'Account non trovato.' });
    if (!await bcrypt.compare(password, user.password_hash)) {
      return res.status(403).json({ success: false, error: 'Password non corretta.' });
    }
    const { data: deleted, error: deleteError } = await supabase.from('users')
      .delete().eq('id', req.user.userId).eq('password_hash', user.password_hash).select('id');
    if (deleteError) throw new Error(deleteError.message);
    if (!deleted || deleted.length !== 1) {
      return res.status(409).json({ success: false, error: 'Account non eliminato. Accedi di nuovo e riprova.' });
    }
    return res.json({ success: true });
  } catch (err) {
    return fail(res, err, 'auth/delete-account');
  }
});

module.exports = router;
module.exports.nicknameProblem = nicknameProblem;
module.exports.isUniqueViolation = isUniqueViolation;
module.exports.NICKNAME_COPIES = NICKNAME_COPIES;
module.exports.nicknameReserved = nicknameReserved;
