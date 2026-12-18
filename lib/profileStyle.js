'use strict';

// "Scheda pilota": a light, cosmetic profile customization. The player picks a
// title, a frame colour and an emblem from fixed lists (no free text, so no
// moderation is needed). Some choices are earned; the server decides what is
// unlocked and rejects anything else. Stored in users.profile_style (JSONB).
// Purely cosmetic: it never touches coins, abilities or progression.

// unlock(u) gets { badges, max_wave, max_score, games_played }
const has = id => u => (u.badges || []).includes(id);
const any = (...ids) => u => ids.some(id => (u.badges || []).includes(id));

const TITLES = [
  { id: 'recluta',    label: 'RECLUTA' },
  { id: 'pilota',     label: 'PILOTA DI SELENE' },
  { id: 'cacciatore', label: 'CACCIATORE DI CRISTALLI', hint: '50 partite giocate', unlock: u => (u.games_played || 0) >= 50 },
  { id: 'veterano',   label: 'VETERANO',                hint: 'Arriva alla wave 25', unlock: u => (u.max_wave || 0) >= 25 },
  { id: 'leggenda',   label: 'LEGGENDA LUNARE',         hint: 'Arriva alla wave 40', unlock: u => (u.max_wave || 0) >= 40 },
  { id: 'pioniere',   label: 'PIONIERE',                hint: 'Badge PIONIERE', unlock: has('pioneer') },
  { id: 'og26',       label: 'OG 26',                   hint: 'Streak invernale completata', unlock: has('og26') },
  { id: 'raider',     label: 'RAIDER',                  hint: 'Badge RAID', unlock: any('raid', 'raid_top', 'raid_mvp') },
  { id: 'mvp',        label: 'MVP DEL RAID',            hint: 'Badge MVP RAID', unlock: has('raid_mvp') }
];

// colours of the frame around the avatar, on the profile, BASE and leaderboard
const FRAMES = [
  { id: 'argento', label: 'ARGENTO', color: '#c9d3ff' },
  { id: 'ciano',   label: 'CIANO',   color: '#7ef0ff' },
  { id: 'giada',   label: 'GIADA',   color: '#4fe08a' },
  { id: 'viola',   label: 'VIOLA',   color: '#c77dff' },
  { id: 'oro',     label: 'ORO',     color: '#f2c14e', hint: 'Arriva alla wave 20', unlock: u => (u.max_wave || 0) >= 20 },
  { id: 'cristallo', label: 'CRISTALLO', color: '#ff3fa4', hint: 'Badge RAID', unlock: any('raid', 'raid_top', 'raid_mvp') }
];

// pixel icons from public/js/icons.js
const EMBLEMS = [
  { id: 'moon' }, { id: 'star' }, { id: 'bolt' }, { id: 'planet' }, { id: 'heart' },
  { id: 'shield' }, { id: 'gamepad' }, { id: 'snow' },
  { id: 'fire',  hint: '100 partite giocate', unlock: u => (u.games_played || 0) >= 100 },
  { id: 'skull', hint: 'Arriva alla wave 30', unlock: u => (u.max_wave || 0) >= 30 },
  { id: 'crown', hint: 'Badge TOP 10 RAID', unlock: any('raid_top', 'raid_mvp') }
];

const LISTS = { title: TITLES, frame: FRAMES, emblem: EMBLEMS };
const DEFAULT = { title: 'recluta', frame: 'argento', emblem: 'moon' };

const unlocked = (opt, user) => !opt.unlock || !!opt.unlock(user || {});

// The style to show: what was picked, falling back to the default for any
// choice that is unknown (an old id) or no longer unlocked.
function resolve(style, user) {
  const s = style && typeof style === 'object' ? style : {};
  const out = {};
  for (const [key, list] of Object.entries(LISTS)) {
    const opt = list.find(o => o.id === s[key]);
    out[key] = opt && (!user || unlocked(opt, user)) ? opt.id : DEFAULT[key];
  }
  return out;
}

// For the editor: every option with its locked state and how to earn it.
function options(user) {
  const view = list => list.map(o => ({
    id: o.id, label: o.label || o.id, color: o.color, hint: o.hint || null, locked: !unlocked(o, user)
  }));
  return { title: view(TITLES), frame: view(FRAMES), emblem: view(EMBLEMS) };
}

// Checks a requested change; returns { style } or { error }.
function validate(body, user, current) {
  const next = resolve(current, user);
  for (const key of Object.keys(LISTS)) {
    if (body[key] === undefined) continue;
    const opt = LISTS[key].find(o => o.id === body[key]);
    if (!opt) return { error: 'Scelta non valida' };
    if (!unlocked(opt, user)) return { error: 'Non l\'hai ancora sbloccato' };
    next[key] = opt.id;
  }
  return { style: next };
}

// Small public view for leaderboards: ids only, the client knows the looks.
function publicView(style, user) {
  const r = resolve(style, user);
  const title = TITLES.find(t => t.id === r.title);
  return { title: title ? title.label : null, frame: r.frame, emblem: r.emblem };
}

module.exports = { TITLES, FRAMES, EMBLEMS, DEFAULT, resolve, options, validate, publicView };
