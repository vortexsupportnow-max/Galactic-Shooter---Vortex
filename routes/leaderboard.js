const express = require('express');
const { getDB } = require('../db/database');
const { fail } = require('../lib/respond');
const Social = require('./social');
const PS = require('../lib/profileStyle');

const router = express.Router();

// Profile badges (e.g. OG 26) shown next to the nickname, and the equipped
// aura (the podium draws the top 3 ships). Non-fatal: a leaderboard without
// badges is better than no leaderboard.
async function withBadges(supabase, rows) {
  if (!Array.isArray(rows) || !rows.length) return rows || [];
  try {
    const ids = [...new Set(rows.map(r => r.user_id).filter(id => id != null))];
    if (!ids.length) return rows;
    const { data, error } = await supabase.from('users').select('id, badges, equipped_skin, profile_style, max_wave, games_played').in('id', ids);
    if (error) throw new Error(error.message);
    const byId = new Map((data || []).map(u => [String(u.id), u]));
    return rows.map(r => {
      const u = byId.get(String(r.user_id));
      return { ...r, badges: (u && u.badges) || [], skin: (u && u.equipped_skin) || 'default', style: u ? PS.publicView(u.profile_style, u) : null };
    });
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

// Public preview of a "batti il mio record" link, for the start screen of a
// visitor who has no account yet: who sent it and the score to beat.
router.get('/challenge', async (req, res) => {
  try {
    const code = Social.validCode(req.query.code);
    if (!code) return res.json({ success: false, error: 'Codice sfida non valido' });
    const data = await Social.challengePreview(code);
    if (!data) return res.json({ success: false, error: 'Sfida non trovata' });
    res.json({ success: true, data });
  } catch (err) {
    return fail(res, err, 'leaderboard/challenge');
  }
});

module.exports = router;
