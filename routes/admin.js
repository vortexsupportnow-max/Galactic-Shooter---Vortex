'use strict';

// ADMIN panel API, for the owner's account only (see lib/admin.js).
//
// Every request needs: a normal session (authMiddleware, mounted in server.js),
// that session's account being ADMIN_USER_ID, and an admin token from
// POST /admin/session (password typed again, 30 minutes). Every change is
// written to admin_log. On purpose there is no way to hand out coins, gems or
// items: if the account were ever stolen, the panel can't be used to flood the
// game with currency.

const express = require('express');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { getDB } = require('../db/database');
const { fail } = require('../lib/respond');
const A = require('../lib/admin');
const S = require('../lib/season');
const R = require('../lib/raid');
const { nicknameProblem, isUniqueViolation, NICKNAME_COPIES, nicknameReserved } = require('./auth');

const router = express.Router();

// a wrong password here should be rare: few tries, then wait
const sessionLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 5, standardHeaders: true, legacyHeaders: false });
const MAX_REASON = 120;

// Everyone but the admin gets the same 404 as an unknown route.
function onlyAdmin(req, res, next) {
  if (!req.user || !A.isAdminId(req.user.userId)) return res.status(404).json({ success: false, error: 'Endpoint non trovato' });
  next();
}

async function loadAdmin(supabase, userId) {
  const { data, error } = await supabase.from('users')
    .select('id, nickname, password_hash, token_version').eq('id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function needAdminToken(req, res, next) {
  try {
    const user = await loadAdmin(getDB(), req.user.userId);
    if (!user || !A.verifyAdminToken(req.headers['x-admin-token'], user)) {
      return res.json({ success: false, error: 'Sessione admin scaduta: inserisci di nuovo la password', adminExpired: true });
    }
    req.admin = user;
    next();
  } catch (err) {
    return fail(res, err, 'admin/token');
  }
}

async function log(supabase, adminId, action, targetId, detail) {
  try {
    const { error } = await supabase.from('admin_log')
      .insert({ admin_id: adminId, action, target_id: targetId == null ? null : targetId, detail: detail || {} });
    if (error) console.warn('[admin] log not saved:', error.message);
  } catch (e) {
    console.warn('[admin] log not saved:', e && e.message);
  }
}

async function target(supabase, id) {
  if (!/^\d+$/.test(String(id || ''))) return null;
  const { data, error } = await supabase.from('users')
    .select('id, nickname, is_guest, banned_at, token_version, old_nickname, rename_pending').eq('id', id).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

// Takes a player off every board: classic scores, the last week of daily
// challenges, and this week's raid (their damage is taken off the boss too).
async function removeFromBoards(supabase, userId) {
  const removed = { scores: 0, daily: 0, raid: 0 };
  const { data: sc, error: e1 } = await supabase.from('scores').delete().eq('user_id', userId).select('id');
  if (e1) throw new Error(e1.message);
  removed.scores = (sc || []).length;
  const days = [];
  for (let i = 0; i < 7; i++) days.push(S.romeDay(S.clock.now() - i * 86400000));
  const { data: dr, error: e2 } = await supabase.from('daily_runs').delete().eq('user_id', userId).in('day', days).select('id');
  if (e2) throw new Error(e2.message);
  removed.daily = (dr || []).length;
  const week = R.weekOf(S.clock.now());
  const { data: hit, error: e3 } = await supabase.from('raid_hits').select('damage').eq('week', week).eq('user_id', userId).maybeSingle();
  if (e3) throw new Error(e3.message);
  if (hit && hit.damage > 0) {
    const { data: wk } = await supabase.from('raid_weeks').select('damage').eq('week', week).maybeSingle();
    if (wk) await supabase.from('raid_weeks').update({ damage: Math.max(0, (wk.damage || 0) - hit.damage) }).eq('week', week);
    await supabase.from('raid_hits').update({ damage: 0 }).eq('week', week).eq('user_id', userId);
    removed.raid = hit.damage;
  }
  await supabase.from('users').update({ max_score: 0, max_wave: 0 }).eq('id', userId);
  return removed;
}

router.use(onlyAdmin);

// Password again → admin token for 30 minutes
router.post('/session', sessionLimiter, async (req, res) => {
  try {
    const supabase = getDB();
    const password = req.body && req.body.password;
    if (typeof password !== 'string' || !password || password.length > 72) {
      return res.json({ success: false, error: 'Inserisci la password' });
    }
    const user = await loadAdmin(supabase, req.user.userId);
    if (!user || !(await bcrypt.compare(password, user.password_hash || ''))) {
      await log(supabase, req.user.userId, 'session_denied', null, {});
      return res.json({ success: false, error: 'Password errata' });
    }
    await log(supabase, user.id, 'session', null, {});
    res.json({ success: true, data: { token: A.signAdminToken(user), ttl: A.ADMIN_TOKEN_TTL } });
  } catch (err) {
    return fail(res, err, 'admin/session');
  }
});

router.get('/stats', needAdminToken, async (req, res) => {
  try {
    const supabase = getDB();
    const { data, error } = await supabase.rpc('admin_stats', { p_day: S.romeDay(S.clock.now()) });
    if (error) throw new Error(error.message);
    const week = R.weekOf(S.clock.now());
    const { data: raid } = await supabase.from('raid_weeks').select('boss_id, hp, damage, defeated_at').eq('week', week).maybeSingle();
    const { data: recent } = await supabase.from('admin_log').select('action, target_id, detail, created_at')
      .order('created_at', { ascending: false }).limit(15);
    res.json({ success: true, data: { ...(Array.isArray(data) ? data[0] : data), raid: raid || null, log: recent || [] } });
  } catch (err) {
    return fail(res, err, 'admin/stats');
  }
});

router.get('/find', needAdminToken, async (req, res) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 2 || q.length > 20) return res.json({ success: false, error: 'Scrivi almeno 2 lettere del nickname' });
    const { data, error } = await getDB().rpc('admin_find', { p_query: q });
    if (error) throw new Error(error.message);
    res.json({ success: true, data: data || [] });
  } catch (err) {
    return fail(res, err, 'admin/find');
  }
});

router.post('/rename', needAdminToken, async (req, res) => {
  try {
    const supabase = getDB();
    const { userId, nickname } = req.body || {};
    const t = await target(supabase, userId);
    if (!t) return res.json({ success: false, error: 'Pilota non trovato' });
    const problem = nicknameProblem(nickname);
    if (problem) return res.json({ success: false, error: problem });
    if (nickname === t.nickname) return res.json({ success: false, error: 'È già il suo nickname' });
    if (await nicknameReserved(supabase, nickname, t.id)) return res.json({ success: false, error: 'Nickname già in uso' });
    // The player may not know the new name: the old one keeps working for login
    // (findAccount in routes/auth.js) and the game shows the new one once. If the
    // first notice was never seen, keep the name the player actually knows.
    let oldNickname = t.rename_pending && t.old_nickname ? t.old_nickname : String(t.nickname).toLowerCase();
    if (oldNickname === nickname.toLowerCase()) oldNickname = null; // renamed back
    const patch = t.is_guest ? { nickname } : { nickname, old_nickname: oldNickname, rename_pending: !!oldNickname };
    const { error } = await supabase.from('users').update(patch).eq('id', t.id);
    if (error) {
      if (isUniqueViolation(error)) return res.json({ success: false, error: 'Nickname già in uso' });
      throw new Error(error.message);
    }
    for (const table of NICKNAME_COPIES) {
      try { await supabase.from(table).update({ nickname }).eq('user_id', t.id); } catch (e) { /* best effort */ }
    }
    await log(supabase, req.admin.id, 'rename', t.id, { from: t.nickname, to: nickname });
    res.json({ success: true, data: { id: t.id, nickname } });
  } catch (err) {
    return fail(res, err, 'admin/rename');
  }
});

// Suspend: no login, every session ends, off the boards. Lift: login again.
router.post('/ban', needAdminToken, async (req, res) => {
  try {
    const supabase = getDB();
    const { userId, banned } = req.body || {};
    const reason = String((req.body && req.body.reason) || '').slice(0, MAX_REASON);
    const t = await target(supabase, userId);
    if (!t) return res.json({ success: false, error: 'Pilota non trovato' });
    if (String(t.id) === String(req.admin.id)) return res.json({ success: false, error: 'Non puoi sospendere il tuo account' });
    if (banned) {
      const { error } = await supabase.from('users')
        .update({ banned_at: new Date(S.clock.now()).toISOString(), banned_reason: reason || null, token_version: (t.token_version || 0) + 1 })
        .eq('id', t.id);
      if (error) throw new Error(error.message);
      const removed = await removeFromBoards(supabase, t.id);
      await log(supabase, req.admin.id, 'ban', t.id, { nickname: t.nickname, reason, removed });
      return res.json({ success: true, data: { banned: true, removed } });
    }
    const { error } = await supabase.from('users').update({ banned_at: null, banned_reason: null }).eq('id', t.id);
    if (error) throw new Error(error.message);
    await log(supabase, req.admin.id, 'unban', t.id, { nickname: t.nickname });
    res.json({ success: true, data: { banned: false } });
  } catch (err) {
    return fail(res, err, 'admin/ban');
  }
});

// Off the boards without suspending (e.g. a suspicious score)
router.post('/clear-scores', needAdminToken, async (req, res) => {
  try {
    const supabase = getDB();
    const t = await target(supabase, (req.body || {}).userId);
    if (!t) return res.json({ success: false, error: 'Pilota non trovato' });
    const removed = await removeFromBoards(supabase, t.id);
    await log(supabase, req.admin.id, 'clear_scores', t.id, { nickname: t.nickname, removed });
    res.json({ success: true, data: { removed } });
  } catch (err) {
    return fail(res, err, 'admin/clear-scores');
  }
});

module.exports = router;
