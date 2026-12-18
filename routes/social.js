'use strict';

// Social routes, mounted on the game router (routes/game.js calls install):
//
//  "BATTI IL MIO RECORD" share links (/?sfida=<code>)
//    kind 'classic': beat a score in a normal endless run. The friend plays a
//      regular run; save-score files the result under the code too.
//    kind 'daily':   replay that day's Sfida del giorno (same seed, modifiers
//      and loadout), any day later. /challenge/start + /challenge/finish.
//    Challenges pay nothing: they are bragging rights, never progression.
//
//  RAID LUNARE (lib/raid.js): the weekly community boss.

const { randomBytes } = require('crypto');
const { getDB } = require('../db/database');
const { fail } = require('../lib/respond');
const userLock = require('../middleware/userLock');
const S = require('../lib/season');
const D = require('../lib/daily');
const R = require('../lib/raid');
const RUN_SESSION = require('../lib/runSession');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;
const RUN_ID_RE = /^[0-9a-f]{32}$/;
const BOARD_SIZE = 20;
const DAILY_CHALLENGE_DAYS = 30; // how far back a daily result can be shared

function newCode() {
  return Array.from(randomBytes(6), b => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}
function newRunId() {
  return Array.from(randomBytes(16), b => b.toString(16).padStart(2, '0')).join('');
}
function validCode(code) {
  return typeof code === 'string' && CODE_RE.test(code.toUpperCase()) ? code.toUpperCase() : null;
}
const isUnique = err => !!err && (err.code === '23505' || /duplicate key|already exists/i.test(err.message || ''));

async function loadChallenge(supabase, code) {
  const { data, error } = await supabase.from('challenges')
    .select('code, user_id, nickname, kind, day, score, wave, created_at').eq('code', code).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function challengeBoard(supabase, code) {
  const { data, error } = await supabase.from('challenge_entries')
    .select('user_id, nickname, score, wave, updated_at').eq('code', code);
  if (error) throw new Error(error.message);
  return (data || []).filter(r => r.score != null)
    .sort((a, b) => b.score - a.score || (a.updated_at < b.updated_at ? -1 : 1));
}

// Keeps the best score of a player on a challenge (creates the entry)
async function saveEntry(supabase, code, userId, nickname, score, wave, extra = {}) {
  const { data: entry, error } = await supabase.from('challenge_entries')
    .select('id, score').eq('code', code).eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  const now = new Date(S.clock.now()).toISOString();
  if (!entry) {
    const { error: insErr } = await supabase.from('challenge_entries')
      .insert({ code, user_id: userId, nickname, score, wave, updated_at: now, ...extra });
    if (insErr && !isUnique(insErr)) throw new Error(insErr.message);
    return { best: score, improved: true };
  }
  const improved = entry.score == null || score > entry.score;
  const patch = { ...extra, nickname };
  if (improved) Object.assign(patch, { score, wave, updated_at: now });
  const { error: upErr } = await supabase.from('challenge_entries').update(patch).eq('id', entry.id);
  if (upErr) throw new Error(upErr.message);
  return { best: improved ? score : entry.score, improved };
}

// Called by save-score for a classic run started from a share link. Never
// fails the save: the run itself is already stored.
async function recordClassicChallenge(supabase, userId, nickname, rawCode, score, wave) {
  const code = validCode(rawCode);
  if (!code) return null;
  try {
    const ch = await loadChallenge(supabase, code);
    if (!ch || ch.kind !== 'classic') return null;
    const { best } = await saveEntry(supabase, code, userId, nickname, score, wave);
    const board = await challengeBoard(supabase, code);
    const rank = board.findIndex(r => String(r.user_id) === String(userId)) + 1;
    return { code, best, rank, total: board.length, target: ch.score, beaten: ch.user_id !== userId && score > ch.score };
  } catch (e) {
    console.warn('challenge score not filed (non-fatal):', e.message);
    return null;
  }
}

function publicChallenge(ch, board) {
  return {
    code: ch.code, kind: ch.kind, day: ch.day, nickname: ch.nickname,
    score: ch.score, wave: ch.wave, players: board.length
  };
}

// ── RAID LUNARE helpers ──────────────────────────────────────────────────────
async function ensureWeek(supabase, week) {
  const read = async () => {
    const { data, error } = await supabase.from('raid_weeks')
      .select('week, boss_id, hp, damage, players, defeated_at').eq('week', week).maybeSingle();
    if (error) throw new Error(error.message);
    return data;
  };
  const found = await read();
  if (found) return found;
  // Sized on the players active in the 7 days before the week starts
  const since = new Date(Date.parse(week) - 7 * S.DAY_MS).toISOString();
  const { data: players, error: cntErr } = await supabase.rpc('raid_active_players', { p_since: since });
  if (cntErr) throw new Error(cntErr.message);
  const n = Number(Array.isArray(players) ? players[0] : players) || 0;
  const { error: insErr } = await supabase.from('raid_weeks')
    .insert({ week, boss_id: R.bossFor(week).id, hp: R.hpFor(n), players: n });
  if (insErr && !isUnique(insErr)) throw new Error(insErr.message);
  return read();
}

async function raidBoard(supabase, week) {
  const { data, error } = await supabase.rpc('raid_board', { p_week: week });
  if (error) throw new Error(error.message);
  return data || [];
}

async function myHits(supabase, week, userId) {
  const { data, error } = await supabase.from('raid_hits')
    .select('id, week, damage, attempts, day, day_attempts, run_id, run_started_at, reward_claimed')
    .eq('week', week).eq('user_id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

const attemptsUsedToday = (hits, today) => (hits && hits.day === today ? hits.day_attempts || 0 : 0);

// Prizes of past weeks the player can claim: fallen boss, damage dealt, unclaimed
async function raidPrizes(supabase, userId, week) {
  const weeks = R.pastWeeks(week);
  const { data: rows, error } = await supabase.from('raid_hits')
    .select('id, week, damage, reward_claimed').eq('user_id', userId).in('week', weeks);
  if (error) throw new Error(error.message);
  const out = [];
  for (const h of rows || []) {
    if (h.reward_claimed || !(h.damage > 0)) continue;
    const { data: w, error: wErr } = await supabase.from('raid_weeks')
      .select('week, boss_id, defeated_at').eq('week', h.week).maybeSingle();
    if (wErr) throw new Error(wErr.message);
    if (!w || !w.defeated_at) continue;
    const board = await raidBoard(supabase, h.week);
    const rank = board.findIndex(r => String(r.user_id) === String(userId)) + 1;
    out.push({ id: h.id, week: h.week, bossId: w.boss_id, rank, rewards: R.rewardsFor(rank) });
  }
  return out.sort((a, b) => (a.week < b.week ? 1 : -1));
}

function install(router, { toCount, describeReward, grantRewards, MAX_SCORE_PER_WAVE, MAX_ENEMIES_PER_WAVE }) {
  // ── Share links ────────────────────────────────────────────────────────────
  router.post('/challenge/create', userLock('challenge-create'), async (req, res) => {
    try {
      const supabase = getDB();
      const userId = req.user.userId;
      const from = (req.body || {}).from;
      const { data: user, error: userErr } = await supabase.from('users')
        .select('nickname, last_run').eq('id', userId).single();
      if (userErr) throw new Error(userErr.message);

      let spec;
      if (from === 'classic') {
        const run = user.last_run;
        if (!run || !Number.isFinite(Number(run.score))) return res.json({ success: false, error: 'Gioca una partita prima di lanciare una sfida' });
        spec = { kind: 'classic', day: null, score: Math.floor(run.score), wave: Math.floor(run.wave) || 0 };
      } else if (from === 'daily') {
        const day = typeof req.body.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.day) ? req.body.day : D.today();
        if (S.dayDiff(day, D.today()) < 0 || S.dayDiff(day, D.today()) > DAILY_CHALLENGE_DAYS) {
          return res.json({ success: false, error: 'Sfida del giorno troppo vecchia' });
        }
        const { data: run, error: runErr } = await supabase.from('daily_runs')
          .select('score, wave').eq('user_id', userId).eq('day', day).maybeSingle();
        if (runErr) throw new Error(runErr.message);
        if (!run || run.score == null) return res.json({ success: false, error: 'Concludi la sfida del giorno prima di condividerla' });
        spec = { kind: 'daily', day, score: run.score, wave: run.wave };
      } else {
        return res.json({ success: false, error: 'Sfida non valida' });
      }

      // Sharing the same result twice gives the same link
      const { data: mine, error: mineErr } = await supabase.from('challenges')
        .select('code, kind, day, score').eq('user_id', userId);
      if (mineErr) throw new Error(mineErr.message);
      const same = (mine || []).find(c => c.kind === spec.kind && (c.day || null) === spec.day && c.score === spec.score);
      if (same) return res.json({ success: true, data: { code: same.code } });

      for (let attempt = 0; attempt < 6; attempt++) {
        const code = newCode();
        const { error } = await supabase.from('challenges').insert({
          code, user_id: userId, nickname: user.nickname, ...spec, created_at: new Date(S.clock.now()).toISOString()
        });
        if (error) { if (isUnique(error)) continue; throw new Error(error.message); }
        await saveEntry(supabase, code, userId, user.nickname, spec.score, spec.wave);
        return res.json({ success: true, data: { code } });
      }
      return res.json({ success: false, error: 'Riprova tra un attimo' });
    } catch (err) {
      return fail(res, err, `game${req.path}`);
    }
  });

  router.get('/challenge', async (req, res) => {
    try {
      const code = validCode(req.query.code);
      if (!code) return res.json({ success: false, error: 'Codice sfida non valido' });
      const supabase = getDB();
      const ch = await loadChallenge(supabase, code);
      if (!ch) return res.json({ success: false, error: 'Sfida non trovata: forse è stata cancellata' });
      const userId = req.user.userId;
      const board = await challengeBoard(supabase, code);
      const myIndex = board.findIndex(r => String(r.user_id) === String(userId));
      res.json({
        success: true,
        data: {
          ...publicChallenge(ch, board),
          mine: String(ch.user_id) === String(userId),
          daily: ch.kind === 'daily' ? D.challengeFor(ch.day) : null,
          board: board.slice(0, BOARD_SIZE).map((r, i) => ({
            rank: i + 1, nickname: r.nickname, score: r.score, wave: r.wave,
            me: String(r.user_id) === String(userId), owner: String(r.user_id) === String(ch.user_id)
          })),
          me: myIndex >= 0 ? { rank: myIndex + 1, score: board[myIndex].score } : null
        }
      });
    } catch (err) {
      return fail(res, err, `game${req.path}`);
    }
  });

  // A seeded replay of a daily challenge: one attempt id at a time
  router.post('/challenge/start', userLock('challenge-start'), async (req, res) => {
    try {
      const code = validCode((req.body || {}).code);
      if (!code) return res.json({ success: false, error: 'Codice sfida non valido' });
      const supabase = getDB();
      const ch = await loadChallenge(supabase, code);
      if (!ch || ch.kind !== 'daily') return res.json({ success: false, error: 'Sfida non trovata' });
      const userId = req.user.userId;
      const { data: user, error } = await supabase.from('users').select('nickname').eq('id', userId).single();
      if (error) throw new Error(error.message);
      const runId = newRunId();
      const extra = { run_id: runId, started_at: new Date(S.clock.now()).toISOString() };
      const { data: entry, error: eErr } = await supabase.from('challenge_entries')
        .select('id').eq('code', code).eq('user_id', userId).maybeSingle();
      if (eErr) throw new Error(eErr.message);
      if (entry) {
        const { error: upErr } = await supabase.from('challenge_entries').update(extra).eq('id', entry.id);
        if (upErr) throw new Error(upErr.message);
      } else {
        const { error: insErr } = await supabase.from('challenge_entries')
          .insert({ code, user_id: userId, nickname: user.nickname, score: null, ...extra });
        if (insErr) throw new Error(insErr.message);
      }
      res.json({ success: true, data: { runId } });
    } catch (err) {
      return fail(res, err, `game${req.path}`);
    }
  });

  router.post('/challenge/finish', userLock('challenge-finish'), async (req, res) => {
    try {
      const body = req.body || {};
      const code = validCode(body.code);
      if (!code || typeof body.runId !== 'string' || !RUN_ID_RE.test(body.runId)) {
        return res.json({ success: false, error: 'Sfida non registrata dal server.' });
      }
      const score = Number(body.score), wave = Number(body.wave);
      const kills = toCount(body.kills, -1);
      if (!Number.isInteger(score) || !Number.isInteger(wave) || score < 0 || wave < 1 || wave > D.DAILY_WAVES || kills < 0) {
        return res.json({ success: false, error: 'Dati della sfida non validi' });
      }
      if (score > wave * MAX_SCORE_PER_WAVE) return res.json({ success: false, error: 'Sfida rifiutata: punteggio non plausibile' });
      if (kills > wave * MAX_ENEMIES_PER_WAVE) return res.json({ success: false, error: 'Sfida rifiutata: nemici abbattuti non plausibili' });

      const supabase = getDB();
      const userId = req.user.userId;
      const { data: entry, error } = await supabase.from('challenge_entries')
        .select('id, run_id, started_at').eq('code', code).eq('user_id', userId).maybeSingle();
      if (error) throw new Error(error.message);
      if (!entry || entry.run_id !== body.runId) return res.json({ success: false, error: 'Sfida già salvata o non valida.' });

      // Consume the attempt first: a double submit can't count twice
      const { data: used, error: useErr } = await supabase.from('challenge_entries')
        .update({ run_id: null }).eq('id', entry.id).eq('run_id', body.runId).select('id');
      if (useErr) throw new Error(useErr.message);
      if (!used || used.length !== 1) return res.json({ success: false, error: 'Sfida già salvata o non valida.' });

      const elapsed = S.clock.now() - Date.parse(entry.started_at);
      if (elapsed > D.MAX_RUN_MS) return res.json({ success: false, error: 'Sfida scaduta: va conclusa entro un\'ora.' });
      if (elapsed < (wave - 1) * RUN_SESSION.MIN_MS_PER_WAVE) {
        return res.json({ success: false, error: 'Sfida rifiutata: troppo veloce per le ondate raggiunte' });
      }

      const { data: user, error: uErr } = await supabase.from('users').select('nickname').eq('id', userId).single();
      if (uErr) throw new Error(uErr.message);
      const ch = await loadChallenge(supabase, code);
      if (!ch) return res.json({ success: false, error: 'Sfida non trovata' });
      const { best, improved } = await saveEntry(supabase, code, userId, user.nickname, score, wave);
      const board = await challengeBoard(supabase, code);
      const rank = board.findIndex(r => String(r.user_id) === String(userId)) + 1;
      res.json({
        success: true,
        data: { best, improved, rank, total: board.length, target: ch.score, beaten: String(ch.user_id) !== String(userId) && score > ch.score }
      });
    } catch (err) {
      return fail(res, err, `game${req.path}`);
    }
  });

  // ── RAID LUNARE ────────────────────────────────────────────────────────────
  router.get('/raid', async (req, res) => {
    try {
      const supabase = getDB();
      const userId = req.user.userId;
      const week = R.weekOf();
      const w = await ensureWeek(supabase, week);
      const board = await raidBoard(supabase, week);
      const hits = await myHits(supabase, week, userId);
      const myRank = board.findIndex(r => String(r.user_id) === String(userId)) + 1;
      const today = S.romeDay(S.clock.now());
      const prizes = (await raidPrizes(supabase, userId, week)).map(p => ({
        week: p.week, bossId: p.bossId, rank: p.rank,
        rewards: p.rewards.map(r => ({ ...r, description: describeReward(r) }))
      }));
      res.json({
        success: true,
        data: {
          week,
          boss: R.bossFor(week),
          hp: Number(w.hp), damage: Math.min(Number(w.damage), Number(w.hp)), players: w.players,
          defeated: !!w.defeated_at,
          msLeft: Math.max(0, R.weekEndMs(week) - S.clock.now()),
          attemptsPerDay: R.ATTEMPTS_PER_DAY,
          attemptsLeft: Math.max(0, R.ATTEMPTS_PER_DAY - attemptsUsedToday(hits, today)),
          attemptMs: R.ATTEMPT_MS,
          me: { damage: hits ? Number(hits.damage) : 0, attempts: hits ? hits.attempts : 0, rank: myRank || null },
          board: board.slice(0, 10).map((r, i) => ({ rank: i + 1, nickname: r.nickname, damage: Number(r.damage), me: String(r.user_id) === String(userId) })),
          fighters: board.length,
          rewards: {
            hit: describeReward({ type: 'badge', badgeId: R.REWARD_BADGES.hit }),
            top: describeReward({ type: 'badge', badgeId: R.REWARD_BADGES.top }),
            mvp: describeReward({ type: 'badge', badgeId: R.REWARD_BADGES.mvp })
          },
          prizes
        }
      });
    } catch (err) {
      return fail(res, err, `game${req.path}`);
    }
  });

  // Uses one of today's attempts right away: leaving a fight still spends it
  router.post('/raid/start', userLock('raid-start'), async (req, res) => {
    try {
      const supabase = getDB();
      const userId = req.user.userId;
      const week = R.weekOf();
      await ensureWeek(supabase, week);
      const today = S.romeDay(S.clock.now());
      const hits = await myHits(supabase, week, userId);
      const used = attemptsUsedToday(hits, today);
      if (used >= R.ATTEMPTS_PER_DAY) {
        return res.json({ success: false, error: `Hai usato i ${R.ATTEMPTS_PER_DAY} tentativi di oggi: torna domani!` });
      }
      const runId = newRunId();
      const now = new Date(S.clock.now()).toISOString();
      const patch = { day: today, day_attempts: used + 1, run_id: runId, run_started_at: now, updated_at: now };
      if (hits) {
        // conditional on the count we read: two starts at once can't both pass

        const { data: done, error } = await supabase.from('raid_hits')
          .update({ ...patch, attempts: (hits.attempts || 0) + 1 })
          .eq('id', hits.id).eq('attempts', hits.attempts || 0).select('id');
        if (error) throw new Error(error.message);
        if (!done || done.length !== 1) return res.json({ success: false, error: 'Riprova tra un attimo' });
      } else {
        const { data: user, error: uErr } = await supabase.from('users').select('nickname').eq('id', userId).single();
        if (uErr) throw new Error(uErr.message);
        const { error } = await supabase.from('raid_hits')
          .insert({ week, user_id: userId, nickname: user.nickname, attempts: 1, ...patch });
        if (error) {
          if (isUnique(error)) return res.json({ success: false, error: 'Riprova tra un attimo' });
          throw new Error(error.message);
        }
      }
      res.json({ success: true, data: { runId, attemptsLeft: R.ATTEMPTS_PER_DAY - used - 1, attemptMs: R.ATTEMPT_MS } });
    } catch (err) {
      return fail(res, err, `game${req.path}`);
    }
  });

  router.post('/raid/finish', userLock('raid-finish'), async (req, res) => {
    try {
      const body = req.body || {};
      if (typeof body.runId !== 'string' || !RUN_ID_RE.test(body.runId)) {
        return res.json({ success: false, error: 'Tentativo non registrato dal server.' });
      }
      const damage = Number(body.damage);
      if (!Number.isInteger(damage) || damage < 0) return res.json({ success: false, error: 'Dati del tentativo non validi' });

      const supabase = getDB();
      const userId = req.user.userId;
      const week = R.weekOf();
      const hits = await myHits(supabase, week, userId);
      if (!hits || hits.run_id !== body.runId) return res.json({ success: false, error: 'Tentativo già salvato o non valido.' });

      const now = S.clock.now();
      const elapsed = now - Date.parse(hits.run_started_at);
      // Consume the attempt id first (conditional): a double submit counts once
      const { data: used, error: useErr } = await supabase.from('raid_hits')
        .update({ run_id: null, run_started_at: null }).eq('id', hits.id).eq('run_id', body.runId).select('id');
      if (useErr) throw new Error(useErr.message);
      if (!used || used.length !== 1) return res.json({ success: false, error: 'Tentativo già salvato o non valido.' });

      if (elapsed > R.MAX_ATTEMPT_MS) return res.json({ success: false, error: 'Tentativo scaduto.' });
      if (damage > R.maxDamage(elapsed)) return res.json({ success: false, error: 'Tentativo rifiutato: danni non plausibili' });

      const total = Number(hits.damage || 0) + damage;
      const { error: upErr } = await supabase.from('raid_hits')
        .update({ damage: total, updated_at: new Date(now).toISOString() }).eq('id', hits.id);
      if (upErr) throw new Error(upErr.message);
      const { data: sum, error: sumErr } = await supabase.rpc('raid_add_damage', { p_week: week, p_damage: damage });
      if (sumErr) throw new Error(sumErr.message);
      const w = Array.isArray(sum) ? sum[0] : sum;
      const board = await raidBoard(supabase, week);
      const rank = board.findIndex(r => String(r.user_id) === String(userId)) + 1;
      const today = S.romeDay(now);
      res.json({
        success: true,
        data: {
          damage, myDamage: total, rank: rank || null,
          communityDamage: w ? Math.min(Number(w.damage), Number(w.hp)) : null, hp: w ? Number(w.hp) : null,
          defeated: !!(w && w.defeated_at),
          attemptsLeft: Math.max(0, R.ATTEMPTS_PER_DAY - (hits.day === today ? hits.day_attempts : 0))
        }
      });
    } catch (err) {
      return fail(res, err, `game${req.path}`);
    }
  });

  router.post('/raid/claim', userLock('raid-claim'), async (req, res) => {
    try {
      const supabase = getDB();
      const userId = req.user.userId;
      const prizes = await raidPrizes(supabase, userId, R.weekOf());
      const won = [];
      const weeks = [];
      for (const p of prizes) {
        const { data: marked, error } = await supabase.from('raid_hits')
          .update({ reward_claimed: true }).eq('id', p.id).eq('reward_claimed', false).select('id');
        if (error) throw new Error(error.message);
        if (!marked || marked.length !== 1) continue;
        won.push(...p.rewards);
        weeks.push({ week: p.week, rank: p.rank });
      }
      const items = won.length ? await grantRewards(supabase, userId, won) : [];
      res.json({ success: true, data: { weeks, rewards: items } });
    } catch (err) {
      return fail(res, err, `game${req.path}`);
    }
  });
}

// Public preview of a share link (no login): shown on the start screen
async function challengePreview(code) {
  const supabase = getDB();
  const ch = await loadChallenge(supabase, code);
  if (!ch) return null;
  const board = await challengeBoard(supabase, code);
  return publicChallenge(ch, board);
}

module.exports = { install, recordClassicChallenge, challengePreview, validCode };
