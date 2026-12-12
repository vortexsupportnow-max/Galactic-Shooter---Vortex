const express = require('express');
const { getDB } = require('../db/database');
const { fail } = require('../lib/respond');
const D = require('../lib/daily');

const router = express.Router();

// Profile badges (e.g. OG 26) shown next to the nickname. Non-fatal: a
// leaderboard without badges is better than no leaderboard.
async function withBadges(supabase, rows) {
  if (!Array.isArray(rows) || !rows.length) return rows || [];
  try {
    const ids = [...new Set(rows.map(r => r.user_id).filter(id => id != null))];
    if (!ids.length) return rows;
    const { data, error } = await supabase.from('users').select('id, badges').in('id', ids);
    if (error) throw new Error(error.message);
    const byId = new Map((data || []).map(u => [String(u.id), u.badges || []]));
    return rows.map(r => ({ ...r, badges: byId.get(String(r.user_id)) || [] }));
  } catch (err) {
    console.warn('leaderboard badges skipped:', err.message);
    return rows;
  }
}

// Only these three values ever reach the RPC — anything else is treated as 'all'.
function filterDate(filter) {
  if (filter === 'daily') return new Date(Date.now() - 86400000).toISOString();
  if (filter === 'weekly') return new Date(Date.now() - 7 * 86400000).toISOString();
  return null;
}

router.get('/scores', async (req, res) => {
  try {
    const supabase = getDB();
    const date = filterDate(req.query.filter || 'all');
    const { data, error } = await supabase.rpc('get_score_leaderboard', { filter_date: date });
    if (error) throw new Error(error.message);
    res.json({ success: true, data: await withBadges(supabase, data) });
  } catch (err) {
    return fail(res, err, 'leaderboard/scores');
  }
});

router.get('/waves', async (req, res) => {
  try {
    const supabase = getDB();
    const date = filterDate(req.query.filter || 'all');
    const { data, error } = await supabase.rpc('get_wave_leaderboard', { filter_date: date });
    if (error) throw new Error(error.message);
    res.json({ success: true, data: await withBadges(supabase, data) });
  } catch (err) {
    return fail(res, err, 'leaderboard/waves');
  }
});

// Sfida del giorno, public: the top 10 of a day (today or a past day) with
// the challenge it was. Feeds the leaderboard reels (scripts/reel.js) and
// anyone who wants to show the board outside the game.
router.get('/daily', async (req, res) => {
  try {
    const today = D.today();
    const q = String(req.query.day || '');
    const day = q === 'yesterday'
      ? new Date(Date.parse(today) - 86400000).toISOString().slice(0, 10)
      : /^\d{4}-\d{2}-\d{2}$/.test(q) && !Number.isNaN(Date.parse(q)) ? q : today;
    if (day > today || day < D.FIRST_DAY) return res.json({ success: false, error: 'Giorno non valido' });
    const supabase = getDB();
    const { data: board, error } = await supabase.rpc('daily_board', { p_day: day });
    if (error) throw new Error(error.message);
    let total = (board || []).length;
    if (total) {
      const { data: rk, error: rkErr } = await supabase.rpc('daily_rank', { p_day: day, p_score: -1, p_finished_at: new Date().toISOString() });
      if (!rkErr) total = Number((Array.isArray(rk) ? rk[0] : rk).total) || total;
    }
    const ch = D.challengeFor(day);
    res.json({
      success: true,
      data: {
        day, number: ch.number, waves: ch.waves, modifiers: ch.modifiers, total,
        board: (board || []).slice(0, 10).map((r, i) => ({ rank: i + 1, nickname: r.nickname, score: r.score, wave: r.wave }))
      }
    });
  } catch (err) {
    return fail(res, err, 'leaderboard/daily');
  }
});

module.exports = router;
