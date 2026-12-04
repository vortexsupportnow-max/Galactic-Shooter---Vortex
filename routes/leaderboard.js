const express = require('express');
const { getDB } = require('../db/database');
const { fail } = require('../lib/respond');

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

router.get('/boss-rush', async (req, res) => {
  try {
    const supabase = getDB();
    const { data, error } = await supabase.rpc('get_boss_rush_leaderboard');
    if (error) throw new Error(error.message);
    res.json({ success: true, data: await withBadges(supabase, data) });
  } catch (err) {
    return fail(res, err, 'leaderboard/boss-rush');
  }
});

module.exports = router;
