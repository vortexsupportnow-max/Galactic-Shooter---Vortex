'use strict';

// WELCOME 2027 · Winter Season: advent calendar, 14-day streak, two-part pass,
// upgrade tokens, bonus wheel spins, new mission types and the New Year gift.
// Runs against the in-memory local DB with the season clock pinned per test.

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));
jest.mock('../../lib/runSession', () => ({
  startRun: jest.fn().mockResolvedValue('0'.repeat(32)),
  consumeRun: jest.fn().mockResolvedValue({ ok: true })
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
const { createLocalClient } = require('../../db/localDb');
const S = require('../../lib/season');
const gameRouter = require('../../routes/game');

const realNow = S.clock.now;
// Noon in Rome on the given Italian day
const at = (day, time = '11:00:00') => Date.parse(`${day}T${time}Z`);
const setDay = (day, time) => { S.clock.now = () => at(day, time); };

let db, userId, app;

async function freshUser(extra = {}) {
  db = createLocalClient(null);
  getDB.mockReturnValue(db);
  await db.from('users').insert({ nickname: 'Tester', password_hash: 'x', ...extra });
  const { data } = await db.from('users').select('id').eq('nickname', 'Tester').single();
  userId = data.id;
}

async function user() {
  const { data } = await db.from('users').select('*').eq('id', userId).single();
  return data;
}

beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { userId, nickname: 'Tester' }; next(); });
  app.use('/api/game', gameRouter);
});
beforeEach(() => freshUser());
afterAll(() => { S.clock.now = realNow; });

const post = (path, body = {}) => request(app).post(`/api/game${path}`).send(body);
const get = path => request(app).get(`/api/game${path}`);

describe('season clock', () => {
  it('uses Italian days', () => {
    expect(S.romeDay(Date.parse('2026-12-10T22:59:59Z'))).toBe('2026-12-10');
    expect(S.romeDay(Date.parse('2026-12-10T23:00:00Z'))).toBe('2026-12-11');
    expect(S.isSeasonStarted(Date.parse('2026-12-10T22:59:59Z'))).toBe(false);
    expect(S.isSeasonActive(Date.parse('2026-12-10T23:00:00Z'))).toBe(true);
    expect(S.isSeasonActive(Date.parse('2027-01-31T23:00:00Z'))).toBe(false);
    expect(S.getSeasonWeek(at('2026-12-28'))).toBe(3);
    expect(S.getSeasonWeek(at('2027-01-31'))).toBe(7);
  });

  it('has 70 unique missions and 30 tiers with rising thresholds', () => {
    expect(S.MISSIONS).toHaveLength(70);
    expect(new Set(S.MISSIONS.map(m => m.id)).size).toBe(70);
    expect(S.PASS_TIERS).toHaveLength(30);
    for (let i = 1; i < 30; i++) expect(S.PASS_TIERS[i].pulsar).toBeGreaterThan(S.PASS_TIERS[i - 1].pulsar);
    const total = S.MISSIONS.reduce((n, m) => n + m.pulsar, 0);
    expect(S.PASS_MAX_PULSAR).toBeLessThan(total);
    expect(S.ADVENT).toHaveLength(22);
    expect(S.ADVENT[0].date).toBe('2026-12-11');
  });
});

describe('before the season starts', () => {
  it('reports it as not started and keeps the calendar shut', async () => {
    setDay('2026-12-10');
    const res = await get('/season-pass');
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ season_id: 'winter_2027', started: false, active: false, advent: null });
    const open = await post('/open-advent', { box: 1 });
    expect(open.body.success).toBe(false);
  });

  it('keeps the classic 30-day streak', async () => {
    setDay('2026-12-10');
    const res = await post('/claim-streak');
    expect(res.body.success).toBe(true);
    expect((await user()).streak_current).toBe(1);
  });
});

describe('advent calendar', () => {
  it('opens today and up to 3 days back, never the future or older boxes', async () => {
    setDay('2026-12-20'); // box 10
    const today = await post('/open-advent', { box: 10 });
    expect(today.body.success).toBe(true);
    expect((await user()).free_mystery_crates).toBe(2);

    expect((await post('/open-advent', { box: 7 })).body.success).toBe(true);   // 3 days back
    expect((await post('/open-advent', { box: 6 })).body.error).toBe('Casella scaduta');
    expect((await post('/open-advent', { box: 11 })).body.error).toBe('Non ancora disponibile');
    expect((await post('/open-advent', { box: 10 })).body.error).toBe('Casella già aperta');
    expect((await post('/open-advent', { box: 99 })).body.success).toBe(false);

    const view = (await get('/season-pass')).body.data.advent;
    expect(view.boxes.find(b => b.box === 11).rewards).toBeNull(); // future stays a surprise
    expect(view.boxes.find(b => b.box === 6).state).toBe('missed');
  });

  it('gives the Christmas ability, Mezzanotte on 1 Jan and the bonus for all 22', async () => {
    setDay('2026-12-25');
    await post('/open-advent', { box: 15 });
    const { data: ab } = await db.from('user_abilities').select('level').eq('user_id', userId).eq('ability_id', 'orbit_garland').maybeSingle();
    expect(ab.level).toBe(1);

    await db.from('user_season_pass').update({ advent_opened: Array.from({ length: 21 }, (_, i) => i + 1) })
      .eq('user_id', userId).eq('season_id', 'winter_2027');
    setDay('2027-01-01');
    const gemsBefore = (await user()).gems;
    const res = await post('/open-advent', { box: 22 });
    expect(res.body.success).toBe(true);
    expect(res.body.data.bonus).toHaveLength(2);
    const { data: skin } = await db.from('user_skins').select('skin_id').eq('user_id', userId).eq('skin_id', 'midnight').maybeSingle();
    expect(skin).toBeTruthy();
    expect((await user()).gems).toBe(gemsBefore + 100);
  });
});

describe('14-day season streak', () => {
  const days = n => {
    const d = new Date(Date.parse('2026-12-14T00:00:00Z') + n * S.DAY_MS);
    return d.toISOString().slice(0, 10);
  };

  it('pays tokens and crates, then the aura and OG 26 badge on day 14', async () => {
    for (let i = 0; i < 14; i++) {
      setDay(days(i));
      const res = await post('/claim-streak');
      expect(res.body.success).toBe(true);
      expect(res.body.data.streakDay).toBe(i + 1);
    }
    const u = await user();
    expect(u.upgrade_tokens).toBe(6);
    expect(u.badges).toEqual(['og26']);
    const { data: skin } = await db.from('user_skins').select('skin_id').eq('user_id', userId).eq('skin_id', 'north_star').maybeSingle();
    expect(skin).toBeTruthy();

    // Same day again: refused. Next day: a new cycle.
    expect((await post('/claim-streak')).body.success).toBe(false);
    setDay(days(14));
    expect((await post('/claim-streak')).body.data.streakDay).toBe(1);
  });

  it('day 14 of a later cycle pays coins and gems instead of the aura', async () => {
    await db.from('users').update({ season_streak: 13, season_streak_last: '2027-01-09', season_streak_cycles: 1, badges: ['og26'] }).eq('id', userId);
    setDay('2027-01-10');
    const res = await post('/claim-streak');
    expect(res.body.data.rewards.map(r => r.type)).toEqual(['coins', 'gems', 'crate']);
    expect((await user()).badges).toEqual(['og26']);
  });

  it('a missed day uses the spare life; a second miss starts over', async () => {
    setDay('2026-12-14'); await post('/claim-streak');
    setDay('2026-12-16');
    let res = await post('/claim-streak');
    expect(res.body.data).toMatchObject({ streakDay: 2, usedLife: true });
    setDay('2026-12-18');
    res = await post('/claim-streak');
    expect(res.body.data).toMatchObject({ streakDay: 1, reset: true });
    expect((await user()).season_streak_life_used).toBe(false);
  });

  it('the classic streak resumes after the season as if paused', async () => {
    await db.from('users').update({ streak_current: 12, streak_last_claim: '2026-12-10' }).eq('id', userId);
    setDay('2027-02-01');
    const res = await post('/claim-streak');
    expect(res.body.success).toBe(true);
    expect((await user()).streak_current).toBe(13);
  });
});

describe('pass tiers', () => {
  it('locks part 2 until 28 Dec and grants crates and spins', async () => {
    setDay('2026-12-20');
    await db.from('user_season_pass').insert({ user_id: userId, season_id: 'winter_2027', pulsar: 50000, claimed_tiers: [] });
    expect((await post('/claim-pass-tier', { tier: 15 })).body.success).toBe(true);
    expect((await user()).free_void_crates).toBe(1);
    expect((await post('/claim-pass-tier', { tier: 5 })).body.success).toBe(true);
    expect((await user()).bonus_wheel_spins).toBe(1);
    expect((await post('/claim-pass-tier', { tier: 16 })).body.error).toMatch(/28 dicembre/);

    setDay('2026-12-28');
    expect((await post('/claim-pass-tier', { tier: 30 })).body.success).toBe(true);
    const { data: skin } = await db.from('user_skins').select('skin_id').eq('user_id', userId).eq('skin_id', 'aurora_borealis').maybeSingle();
    expect(skin).toBeTruthy();
    expect((await post('/claim-pass-tier', { tier: 30 })).body.success).toBe(false);
  });

  it('claims every ready tier at once, leaving part 2 for its date', async () => {
    setDay('2026-12-20');
    const S = require('../../lib/season');
    const pulsar = S.PASS_TIERS.find(t => t.tier === 20).pulsar;
    await db.from('user_season_pass').insert({ user_id: userId, season_id: 'winter_2027', pulsar, claimed_tiers: ['tier_3'] });
    const res = await post('/claim-all-pass-tiers');
    expect(res.body.success).toBe(true);
    const expected = S.PASS_TIERS.filter(t => t.part !== 2 && t.tier !== 3 && t.pulsar <= pulsar).map(t => t.tier);
    expect(res.body.data.tiers).toEqual(expected);
    expect(res.body.data.rewardDescs).toHaveLength(expected.length);
    expect((await post('/claim-all-pass-tiers')).body.success).toBe(false);

    setDay('2026-12-28');
    const again = await post('/claim-all-pass-tiers');
    expect(again.body.data.tiers.every(t => t >= 16 && t <= 20)).toBe(true);
    const { data: row } = await db.from('user_season_pass').select('claimed_tiers').eq('user_id', userId).maybeSingle();
    expect(row.claimed_tiers).toHaveLength(20);
  });
});

describe('upgrade tokens', () => {
  it('pay for a mastery level instead of coins, once its XP is full', async () => {
    setDay('2026-12-20');
    expect((await post('/use-upgrade-token', { abilityId: 'laser' })).body.success).toBe(false); // no tokens
    await db.from('users').update({ upgrade_tokens: 2, coins: 0 }).eq('id', userId);
    expect((await post('/use-upgrade-token', { abilityId: 'laser' })).body.error).toBe('Abilità non sbloccata');
    await db.from('user_abilities').insert({ user_id: userId, ability_id: 'laser', level: 3, stars: 2, mastery: 1, mastery_xp: 0 });
    expect((await post('/use-upgrade-token', { abilityId: 'laser' })).body.error).toMatch(/Usa ancora/);
    await db.from('user_abilities').update({ mastery_xp: 25 }).eq('user_id', userId);
    const res = await post('/use-upgrade-token', { abilityId: 'laser' });
    expect(res.body.data).toMatchObject({ abilityId: 'laser', newLevel: 4, mastery: 2, tokensLeft: 1, coinsSpent: 0 });
    expect((await post('/use-upgrade-token', { abilityId: 'not_real' })).body.error).toBe('Abilità sconosciuta');
  });
});

describe('wheel bonus spins', () => {
  it('spin past the cooldown without resetting it', async () => {
    setDay('2026-12-20');
    const last = new Date().toISOString();
    await db.from('users').update({ last_wheel_spin_at: last, bonus_wheel_spins: 1 }).eq('id', userId);
    const res = await post('/spin-wheel');
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ usedBonusSpin: true, bonusSpinsLeft: 0 });
    const u = await user();
    expect(u.bonus_wheel_spins).toBe(0);
    expect(u.last_wheel_spin_at).toBe(last);
    expect((await post('/spin-wheel')).body.success).toBe(false);
  });
});

describe('missions', () => {
  it('count FURIA boss kills, grazes and no-hit waves', async () => {
    setDay('2026-12-21'); // week 2
    const res = await post('/save-score', {
      runId: '0'.repeat(32), score: 50000, wave: 11, enemiesKilled: 200, gemsCollected: 5,
      grazes: 120, perfectWaves: 4, furyKills: 2
    });
    expect(res.body.success).toBe(true);
    const { data: rows } = await db.from('user_mission_progress').select('mission_id, progress').eq('user_id', userId);
    const p = Object.fromEntries(rows.map(r => [r.mission_id, r.progress]));
    expect(p.w27_w1_8).toBe(1);   // 1 FURIA kill needed
    expect(p.w27_w2_9).toBe(2);   // of 3
    expect(p.w27_w2_7).toBe(100); // grazes, capped at target
    expect(p.w27_w2_8).toBe(4);   // no-hit waves
    expect(p.w27_w3_1).toBeUndefined(); // week 3 still locked
  });

  it('ignores more FURIA kills than boss waves', async () => {
    setDay('2026-12-21');
    await post('/save-score', { runId: '0'.repeat(32), score: 1000, wave: 6, enemiesKilled: 40, furyKills: 9 });
    const { data: row } = await db.from('user_mission_progress').select('progress').eq('user_id', userId).eq('mission_id', 'w27_w1_8').maybeSingle();
    expect(row).toBeNull();
  });

  it('claiming the last mission gives Renna Spaziale', async () => {
    setDay('2027-01-30');
    for (const m of S.MISSIONS) {
      await db.from('user_mission_progress').insert({
        user_id: userId, mission_id: m.id, progress: m.target, completed: true, reward_claimed: m.id !== 'w27_w7_10'
      });
    }
    const res = await post('/claim-mission-reward', { missionId: 'w27_w7_10' });
    expect(res.body.success).toBe(true);
    expect(res.body.data.allMissionsReward).toMatchObject({ type: 'skin', skinId: 'space_reindeer', newSkin: true });
  });
});

describe('event gifts', () => {
  it('has nothing to give before the relaunch', async () => {
    setDay('2026-12-10');
    const g = (await get('/event-gift')).body.data;
    expect(g).toMatchObject({ gifts: [], current: null, open: false });
    expect((await post('/claim-event-gift')).body.success).toBe(false);
  });

  it('gives every pilot the welcome pack once from 11 Dec (launch day)', async () => {
    setDay('2026-12-11');
    const g = (await get('/event-gift')).body.data;
    expect(g.gifts.map(x => x.id)).toEqual(['launch_2026']);
    expect(g.current).toMatchObject({ id: 'launch_2026', kind: 'welcome', claimed: false });
    const before = await user();
    const res = await post('/claim-event-gift');
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ id: 'launch_2026', next: null });
    const after = await user();
    expect(after.coins - before.coins).toBe(2000);
    expect(after.free_mystery_crates - before.free_mystery_crates).toBe(1);
    expect((await post('/claim-event-gift')).body.success).toBe(false);
    expect((await get('/event-gift')).body.data).toMatchObject({ current: null, open: false, claimed: true });
  });

  it('offers the PIONIERE pack only to pilots with the badge, before the welcome pack', async () => {
    await freshUser({ badges: ['pioneer'] });
    setDay('2026-12-20');
    const g = (await get('/event-gift')).body.data;
    expect(g.gifts.map(x => x.id)).toEqual(['pioneer_2026', 'launch_2026']);
    const first = await post('/claim-event-gift');
    expect(first.body.data).toMatchObject({ id: 'pioneer_2026', next: 'launch_2026' });
    const u = await user();
    expect(u.coins).toBe(5000);
    expect(u.gems).toBe(50);
    expect((await post('/claim-event-gift')).body.data.id).toBe('launch_2026');
    expect((await post('/claim-event-gift')).body.success).toBe(false);
  });

  it('refuses a badge-gated gift by id without the badge, and unknown ids', async () => {
    setDay('2026-12-20');
    expect((await post('/claim-event-gift', { giftId: 'pioneer_2026' })).body.success).toBe(false);
    expect((await post('/claim-event-gift', { giftId: 'nope' })).body.success).toBe(false);
  });

  it('closes the welcome pack after the season', async () => {
    setDay('2027-02-01');
    expect((await get('/event-gift')).body.data.gifts).toEqual([]);
  });

  it('gives the New Year gift once on 31 Dec or 1 Jan', async () => {
    setDay('2026-12-30');
    expect((await post('/claim-event-gift', { giftId: 'newyear_2027' })).body.success).toBe(false);
    setDay('2026-12-31');
    const g = (await get('/event-gift')).body.data;
    expect(g.gifts.map(x => x.id)).toEqual(['launch_2026', 'newyear_2027']);
    expect((await post('/claim-event-gift', { giftId: 'newyear_2027' })).body.success).toBe(true);
    expect((await post('/claim-event-gift', { giftId: 'newyear_2027' })).body.success).toBe(false);
    expect((await user()).upgrade_tokens).toBe(1);
    expect((await get('/event-gift')).body.data.current.id).toBe('launch_2026');
  });
});

describe('profile', () => {
  it('exposes season currencies, badges and the 14-day streak', async () => {
    setDay('2026-12-20');
    const res = await get('/profile');
    expect(res.body.data).toMatchObject({ bonus_wheel_spins: 0, upgrade_tokens: 0, badges: [] });
    expect(res.body.data.streak).toMatchObject({ mode: 'season14', days: 14, canClaim: true, nextDay: 1 });
    expect(res.body.data.season_pass).toMatchObject({ season_id: 'winter_2027', active: true, part2: false });
  });
});

describe('leaderboard badges', () => {
  it('puts OG 26 next to the nickname', async () => {
    const lb = express();
    lb.use('/api/leaderboard', require('../../routes/leaderboard'));
    await db.from('users').update({ badges: ['og26'] }).eq('id', userId);
    await db.from('scores').insert({ user_id: userId, nickname: 'Tester', score: 1234, wave: 3, enemies_killed: 5 });
    const res = await request(lb).get('/api/leaderboard/scores');
    expect(res.body.data[0]).toMatchObject({ nickname: 'Tester', badges: ['og26'] });
  });
});
