'use strict';

// ===== LOCAL DATABASE (offline / localhost mode) =====
//
// A tiny stand-in for the Supabase client, so the whole game — accounts,
// crates, skins, season pass, leaderboards — runs on a laptop with no cloud
// database. Data lives in memory and is saved to a JSON file after each write.
//
// It implements only the slice of the supabase-js query builder this app uses:
//   from(t).select(cols).eq(c, v).in(c, list).lt(c, v).limit(n)
//          .single() / .maybeSingle()
//          .insert(row|rows) / .update(patch) / .delete() / .upsert(row, {onConflict})
//   rpc(name, args) for the SQL functions defined in db/schema.sql
//
// Never use this in production: it is single-process and has no access control.

const fs = require('fs');
const path = require('path');

// Column defaults mirroring db/schema.sql
const DEFAULTS = {
  users: () => ({
    coins: 0, gems: 0, games_played: 0, max_score: 0, max_wave: 0,
    last_wheel_spin_at: null, free_mystery_crates: 0, free_void_crates: 0,
    equipped_skin: 'default', free_skin_crates: 0, streak_current: 0,
    streak_last_claim: null, role: 'player', recovery_hash: null,
    token_version: 0, failed_logins: 0, locked_until: null,
    terms_version: null, terms_accepted_at: null, run_id: null, run_started_at: null,
    bonus_wheel_spins: 0, upgrade_tokens: 0, badges: [], event_claims: [],
    season_streak: 0, season_streak_last: null, season_streak_life_used: false, season_streak_cycles: 0,
    campaign: {}, is_guest: false, last_run: null, profile_style: {}, loadouts: [], banned_at: null, banned_reason: null, old_nickname: null, rename_pending: false,
    last_seen_at: new Date().toISOString(),
    created_at: new Date().toISOString()
  }),
  user_abilities: () => ({ level: 1, stars: null, mastery: null, fragments: 0, mastery_xp: 0 }),
  scores: () => ({ enemies_killed: 0, created_at: new Date().toISOString() }),
  achievements: () => ({ unlocked_at: new Date().toISOString() }),
  user_skins: () => ({ stars: 1, fragments: 0 }),
  user_season_pass: () => ({
    season_id: 'winter_2027', pulsar: 0, claimed_tiers: [], advent_opened: [],
    created_at: new Date().toISOString(), updated_at: new Date().toISOString()
  }),
  user_mission_progress: () => ({ progress: 0, completed: false, reward_claimed: false, updated_at: new Date().toISOString() }),
  daily_runs: () => ({ run_id: null, score: null, wave: 0, kills: 0, finished_at: null, reward_claimed: false, started_at: new Date().toISOString() }),
  challenges: () => ({ day: null, wave: 0, created_at: new Date().toISOString() }),
  challenge_entries: () => ({ score: null, wave: 0, run_id: null, started_at: null, updated_at: new Date().toISOString() }),
  raid_weeks: () => ({ damage: 0, players: 0, defeated_at: null, created_at: new Date().toISOString() }),
  raid_hits: () => ({ damage: 0, attempts: 0, day: null, day_attempts: 0, run_id: null, run_started_at: null, reward_claimed: false, updated_at: new Date().toISOString() }),
  admin_log: () => ({ target_id: null, detail: {}, created_at: new Date().toISOString() })
};

// Unique constraints (column lists). Nicknames are unique case-insensitively.
const UNIQUE = {
  users: [['nickname']],
  user_abilities: [['user_id', 'ability_id']],
  achievements: [['user_id', 'achievement_id']],
  user_skins: [['user_id', 'skin_id']],
  user_season_pass: [['user_id', 'season_id']],
  user_mission_progress: [['user_id', 'mission_id']],
  daily_runs: [['user_id', 'day']],
  challenges: [['code']],
  challenge_entries: [['code', 'user_id']],
  raid_weeks: [['week']],
  raid_hits: [['week', 'user_id']]
};

const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function keyOf(row, cols, table) {
  return cols.map(c => {
    const v = row[c];
    return table === 'users' && c === 'nickname' && typeof v === 'string' ? v.toLowerCase() : String(v);
  }).join('\u0000');
}

// `target` is a file path (Node), a { load(), save(data) } adapter (e.g. the
// browser sandbox persisting to localStorage), or null for memory only.
class LocalStore {
  constructor(target) {
    this.adapter = target && typeof target === 'object' ? target : null;
    this.file = typeof target === 'string' ? target : null;
    this.data = { tables: {}, seq: {} };
    try {
      if (this.adapter) {
        const loaded = this.adapter.load();
        if (loaded && loaded.tables) this.data = loaded;
      } else if (this.file && fs.existsSync(this.file)) {
        this.data = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      }
    } catch (e) {
      console.warn(`[local-db] could not load saved data, starting empty: ${e.message}`);
    }
    this._saveTimer = null;
  }

  table(name) {
    if (!this.data.tables[name]) this.data.tables[name] = [];
    return this.data.tables[name];
  }

  nextId(name) {
    this.data.seq[name] = (this.data.seq[name] || 0) + 1;
    return this.data.seq[name];
  }

  save() {
    if (this.adapter) {
      try { this.adapter.save(this.data); } catch (e) { console.warn(`[local-db] save failed: ${e.message}`); }
      return;
    }
    if (!this.file) return;
    // Coalesce bursts of writes into one disk write
    if (this._saveTimer) return;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      try {
        fs.mkdirSync(path.dirname(this.file), { recursive: true });
        fs.writeFileSync(this.file, JSON.stringify(this.data));
      } catch (e) {
        console.warn(`[local-db] save failed: ${e.message}`);
      }
    }, 50);
  }

  violatesUnique(table, row, ignore) {
    for (const cols of UNIQUE[table] || []) {
      const k = keyOf(row, cols, table);
      if (this.table(table).some(r => r !== ignore && keyOf(r, cols, table) === k)) return cols;
    }
    return null;
  }
}

function uniqueError(table, cols) {
  return { code: '23505', message: `duplicate key value violates unique constraint "${table}_${cols.join('_')}_key"` };
}

class Query {
  constructor(store, table) {
    this.store = store;
    this.tableName = table;
    this.filters = [];
    this.op = 'select';
    this.columns = '*';
    this.returning = false;
    this.mode = 'many';
    this.max = null;
  }

  select(cols = '*') {
    if (this.op === 'select') this.columns = cols;
    else { this.returning = true; this.columns = cols; }
    return this;
  }
  eq(col, val) {
    // Loose only across types (e.g. a numeric id given as a string), like Postgres casts
    this.filters.push(r => r[col] === val ||
      (r[col] != null && val != null && typeof r[col] !== typeof val && String(r[col]) === String(val)));
    return this;
  }
  in(col, list) { const s = new Set(list); this.filters.push(r => s.has(r[col])); return this; }
  // Timestamps compare as dates, everything else as plain values
  lt(col, val) {
    const num = v => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : v);
    this.filters.push(r => r[col] != null && num(r[col]) < num(val));
    return this;
  }
  limit(n) { this.max = n; return this; }
  order() { return this; }
  single() { this.mode = 'single'; return this; }
  maybeSingle() { this.mode = 'maybe'; return this; }

  insert(rows) { this.op = 'insert'; this.payload = rows; return this; }
  update(patch) { this.op = 'update'; this.payload = patch; return this; }
  delete() { this.op = 'delete'; return this; }
  upsert(rows, opts = {}) { this.op = 'upsert'; this.payload = rows; this.conflict = (opts.onConflict || 'id').split(',').map(s => s.trim()); return this; }

  _project(row) {
    if (!this.columns || this.columns.trim() === '*') return clone(row);
    const out = {};
    for (const c of this.columns.split(',').map(s => s.trim()).filter(Boolean)) out[c] = clone(row[c]);
    return out;
  }

  _matches(row) { return this.filters.every(f => f(row)); }

  _finish(rows) {
    let data = rows.map(r => this._project(r));
    if (this.max != null) data = data.slice(0, this.max);
    if (this.mode === 'single') {
      if (data.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } };
      return { data: data[0], error: null };
    }
    if (this.mode === 'maybe') {
      if (data.length > 1) return { data: null, error: { code: 'PGRST116', message: 'multiple rows returned' } };
      return { data: data[0] || null, error: null };
    }
    return { data, error: null };
  }

  _run() {
    const st = this.store;
    const t = st.table(this.tableName);
    const defaults = DEFAULTS[this.tableName] || (() => ({}));

    switch (this.op) {
      case 'select':
        return this._finish(t.filter(r => this._matches(r)));

      case 'insert': {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload];
        const made = [];
        for (const raw of list) {
          const row = { ...defaults(), ...clone(raw) };
          if (this.tableName === 'users' && process.env.LOCAL_RICH === '1' && raw.coins === undefined) {
            row.coins = 1000000; row.gems = 100000;
          }
          const bad = st.violatesUnique(this.tableName, row, null);
          if (bad) return { data: null, error: uniqueError(this.tableName, bad) };
          row.id = st.nextId(this.tableName);
          made.push(row);
        }
        t.push(...made);
        st.save();
        return this.returning ? this._finish(made) : { data: null, error: null };
      }

      case 'update': {
        const hits = t.filter(r => this._matches(r));
        for (const r of hits) {
          const next = { ...r, ...clone(this.payload) };
          const bad = st.violatesUnique(this.tableName, next, r);
          if (bad) return { data: null, error: uniqueError(this.tableName, bad) };
        }
        for (const r of hits) Object.assign(r, clone(this.payload));
        if (hits.length) st.save();
        return this.returning ? this._finish(hits) : { data: null, error: null };
      }

      case 'delete': {
        const gone = t.filter(r => this._matches(r));
        if (gone.length) {
          st.data.tables[this.tableName] = t.filter(r => !gone.includes(r));
          // ON DELETE CASCADE for everything hanging off a user
          if (this.tableName === 'users') {
            const ids = new Set(gone.map(r => r.id));
            for (const name of Object.keys(st.data.tables)) {
              if (name === 'users') continue;
              st.data.tables[name] = st.data.tables[name].filter(r => !ids.has(r.user_id));
            }
          }
          // challenge_entries hang off challenges(code) too
          if (this.tableName === 'users' || this.tableName === 'challenges') {
            const codes = new Set(st.table('challenges').map(c => c.code));
            st.data.tables.challenge_entries = st.table('challenge_entries').filter(r => codes.has(r.code));
          }
          st.save();
        }
        return this.returning ? this._finish(gone) : { data: null, error: null };
      }

      case 'upsert': {
        const list = Array.isArray(this.payload) ? this.payload : [this.payload];
        const out = [];
        for (const raw of list) {
          const k = keyOf(raw, this.conflict, this.tableName);
          const existing = t.find(r => keyOf(r, this.conflict, this.tableName) === k);
          if (existing) { Object.assign(existing, clone(raw)); out.push(existing); }
          else {
            const row = { ...defaults(), ...clone(raw), id: st.nextId(this.tableName) };
            t.push(row); out.push(row);
          }
        }
        st.save();
        return this.returning ? this._finish(out) : { data: null, error: null };
      }
    }
    return { data: null, error: { message: `unsupported op ${this.op}` } };
  }

  // Thenable: `await query` runs it, like supabase-js
  then(resolve, reject) {
    try { resolve(this._run()); } catch (e) { reject ? reject(e) : resolve({ data: null, error: { message: e.message } }); }
  }
}

function bestPerUser(rows, better) {
  const best = new Map();
  for (const r of rows) {
    const cur = best.get(r.user_id);
    if (!cur || better(r, cur)) best.set(r.user_id, r);
  }
  return [...best.values()];
}

function createLocalClient(file) {
  const store = new LocalStore(file);

  const dailyFinished = day => store.table('daily_runs')
    .filter(r => r.day === day && r.score != null && r.finished_at)
    .sort((a, b) => b.score - a.score || (a.finished_at < b.finished_at ? -1 : 1));

  // Guest accounts never show on public boards (JOIN ... NOT u.is_guest in SQL)
  const guestIds = () => new Set(store.table('users').filter(u => u.is_guest).map(u => u.id));
  const listed = (rows, since) => {
    const guests = guestIds();
    return rows.filter(s => !guests.has(s.user_id) && (since == null || Date.parse(s.created_at) >= since));
  };

  const rpcs = {
    get_score_leaderboard({ filter_date } = {}) {
      const since = filter_date ? Date.parse(filter_date) : null;
      const rows = listed(store.table('scores'), since);
      return bestPerUser(rows, (a, b) => a.score > b.score)
        .sort((a, b) => b.score - a.score).slice(0, 100)
        .map(({ nickname, score, wave, enemies_killed, created_at, user_id }) => ({ nickname, score, wave, enemies_killed, created_at, user_id }));
    },
    get_wave_leaderboard({ filter_date } = {}) {
      const since = filter_date ? Date.parse(filter_date) : null;
      const rows = listed(store.table('scores'), since);
      return bestPerUser(rows, (a, b) => a.wave > b.wave)
        .sort((a, b) => b.wave - a.wave).slice(0, 100)
        .map(({ nickname, wave, score, enemies_killed, created_at, user_id }) => ({ nickname, wave, score, enemies_killed, created_at, user_id }));
    },
    trim_user_scores({ p_user_id, p_keep = 10 } = {}) {
      const mine = store.table('scores').filter(s => s.user_id === p_user_id).sort((a, b) => b.score - a.score);
      const drop = new Set(mine.slice(p_keep));
      if (drop.size) { store.data.tables.scores = store.table('scores').filter(s => !drop.has(s)); store.save(); }
      return null;
    },
    unlock_achievement({ p_user_id, p_achievement_id } = {}) {
      const t = store.table('achievements');
      if (!t.some(a => a.user_id === p_user_id && a.achievement_id === p_achievement_id)) {
        t.push({ id: store.nextId('achievements'), user_id: p_user_id, achievement_id: p_achievement_id, unlocked_at: new Date().toISOString() });
        store.save();
      }
      return null;
    },
    cleanup_old_scores() { return 0; },
    // Sfida del giorno: finished runs of a day, best first (earlier finish wins a tie)
    daily_board({ p_day } = {}) {
      return dailyFinished(p_day).slice(0, 50)
        .map(({ nickname, score, wave, user_id }) => ({ nickname, score, wave, user_id }));
    },
    daily_rank({ p_day, p_score, p_finished_at } = {}) {
      const rows = dailyFinished(p_day);
      const ahead = rows.filter(r => r.score > p_score || (r.score === p_score && r.finished_at < p_finished_at)).length;
      return [{ rank: ahead + 1, total: rows.length }];
    },
    // RAID LUNARE (see db/schema.sql)
    raid_add_damage({ p_week, p_damage } = {}) {
      const w = store.table('raid_weeks').find(r => r.week === p_week);
      if (!w) return [];
      w.damage = Number(w.damage || 0) + Math.max(0, Number(p_damage) || 0);
      if (!w.defeated_at && w.damage >= w.hp) w.defeated_at = new Date().toISOString();
      store.save();
      return [{ damage: w.damage, hp: w.hp, defeated_at: w.defeated_at }];
    },
    raid_active_players({ p_since } = {}) {
      const since = Date.parse(p_since);
      return store.table('users').filter(u => !u.is_guest && Date.parse(u.last_seen_at) >= since).length;
    },
    raid_board({ p_week } = {}) {
      const guests = guestIds();
      return store.table('raid_hits')
        .filter(h => h.week === p_week && h.damage > 0 && !guests.has(h.user_id))
        .sort((a, b) => b.damage - a.damage || (a.updated_at < b.updated_at ? -1 : 1))
        .slice(0, 50)
        .map(({ nickname, damage, user_id }) => ({ nickname, damage, user_id }));
    },
    admin_stats({ p_day } = {}) {
      const users = store.table('users');
      const since = ms => u => u.last_seen_at && Date.now() - Date.parse(u.last_seen_at) < ms;
      const day = 24 * 3600 * 1000;
      return [{
        players: users.filter(u => !u.is_guest).length,
        guests: users.filter(u => u.is_guest).length,
        active_day: users.filter(since(day)).length,
        active_week: users.filter(since(7 * day)).length,
        banned: users.filter(u => u.banned_at).length,
        runs_day: store.table('scores').filter(s => Date.now() - Date.parse(s.created_at) < day).length,
        daily_day: store.table('daily_runs').filter(d => d.day === p_day).length
      }];
    },
    user_try_lock({ p_user_id, p_token, p_ms } = {}) {
      const u = store.table('users').find(r => String(r.id) === String(p_user_id));
      if (!u) return false;
      if (u.op_lock_until && Date.parse(u.op_lock_until) > Date.now()) return false;
      u.op_lock = p_token;
      u.op_lock_until = new Date(Date.now() + Number(p_ms || 0)).toISOString();
      return true;
    },
    user_unlock({ p_user_id, p_token } = {}) {
      const u = store.table('users').find(r => String(r.id) === String(p_user_id));
      if (u && u.op_lock === p_token) { u.op_lock = null; u.op_lock_until = null; }
      return null;
    },
    admin_find({ p_query } = {}) {
      const q = String(p_query || '').toLowerCase();
      return store.table('users')
        .filter(u => String(u.nickname).toLowerCase().includes(q))
        .sort((a, b) => (String(b.nickname).toLowerCase() === q) - (String(a.nickname).toLowerCase() === q))
        .slice(0, 20)
        .map(u => ({ id: u.id, nickname: u.nickname, is_guest: !!u.is_guest, created_at: u.created_at, last_seen_at: u.last_seen_at,
          games_played: u.games_played || 0, max_score: u.max_score || 0, max_wave: u.max_wave || 0, banned_at: u.banned_at || null, banned_reason: u.banned_reason || null }));
    }
  };

  return {
    from: table => new Query(store, table),
    rpc: async (name, args) => {
      const fn = rpcs[name];
      if (!fn) return { data: null, error: { message: `function ${name} does not exist` } };
      try { return { data: fn(args || {}), error: null }; } catch (e) { return { data: null, error: { message: e.message } }; }
    },
    _store: store
  };
}

module.exports = { createLocalClient };
