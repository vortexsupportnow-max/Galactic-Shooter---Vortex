'use strict';

// STELLE + MAESTRIA: duplicates raise stars, uses in runs fill mastery XP and
// each mastery level is confirmed with coins; fully maxed copies convert.

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));
jest.mock('../../lib/runSession', () => ({
  startRun: jest.fn().mockResolvedValue('0'.repeat(32)),
  consumeRun: jest.fn().mockResolvedValue({ ok: true, elapsed: 600000 })
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
const { createLocalClient } = require('../../db/localDb');
const M = require('../../lib/mastery');
const gameRouter = require('../../routes/game');

let db, userId, app;

beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use('/api/game', (req, res, next) => { req.user = { userId }; next(); }, gameRouter);
});
beforeEach(async () => {
  db = createLocalClient(null);
  getDB.mockReturnValue(db);
  const { data } = await db.from('users').insert({ nickname: 'Tester', password_hash: 'x', gems: 100, coins: 100000 })
    .select('id').single();
  userId = data.id;
});
afterEach(() => jest.restoreAllMocks());

const post = (path, body = {}) => request(app).post(`/api/game${path}`).send(body);
const row = async id => (await db.from('user_abilities').select('*').eq('user_id', userId).eq('ability_id', id).maybeSingle()).data;
const me = async () => (await db.from('users').select('*').eq('id', userId).single()).data;

describe('lib/mastery', () => {
  it('splits an old level with the owner caps (4 common/rare, 3 epic/legendary)', () => {
    expect(M.splitLevel(10, 'common')).toEqual({ stars: 5, mastery: 4 });
    expect(M.splitLevel(10, 'rare')).toEqual({ stars: 5, mastery: 4 });
    expect(M.splitLevel(10, 'epic')).toEqual({ stars: 5, mastery: 3 });
    expect(M.splitLevel(10, 'legendary')).toEqual({ stars: 5, mastery: 3 });
    expect(M.splitLevel(1, 'epic')).toEqual({ stars: 1, mastery: 0 });
    expect(M.splitLevel(7, 'rare')).toEqual({ stars: 4, mastery: 3 });
  });

  it('needs s copies to go from s to s+1 stars (10 in all)', () => {
    let st = { stars: 1, fragments: 0 };
    let copies = 0;
    while (!(st = M.addCopy(st)).maxed) copies++;
    expect(copies).toBe(10);
    expect(st.stars).toBe(5);
  });

  it('banks XP only up to the next level', () => {
    const st = { stars: 1, mastery: 0, fragments: 0, mastery_xp: 8, level: 1 };
    expect(M.addMasteryXp(st, 100)).toBe(M.MASTERY_XP[0]);
  });
});

describe('ability copies from geodes', () => {
  it('unlock, then fragments and stars, then gems once at 5 stars', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0); // first common of the pool
    let res = await post('/open-crate', { crateType: 'mystery' });
    const id = res.body.data.results[0].abilityId;
    expect(res.body.data.results[0]).toMatchObject({ alreadyOwned: false, stars: 1, level: 1 });

    res = await post('/open-crate', { crateType: 'mystery' });
    expect(res.body.data.results[0]).toMatchObject({ stars: 2, starUp: true, level: 2 });
    res = await post('/open-crate', { crateType: 'mystery' });
    expect(res.body.data.results[0]).toMatchObject({ stars: 2, fragments: 1, starUp: false });

    await db.from('user_abilities').update({ stars: 5, fragments: 0, mastery: 2, level: 7 }).eq('user_id', userId);
    const gemsBefore = (await me()).gems;
    res = await post('/open-crate', { crateType: 'mystery' });
    expect(res.body.data.results[0]).toMatchObject({ maxedOut: true, gemsCompensation: M.MAXED_ABILITY_GEMS.common });
    expect((await me()).gems).toBe(gemsBefore - 10 + M.MAXED_ABILITY_GEMS.common);
    expect((await row(id)).level).toBe(7);
  });

  it('migrates an old max-level row on the first copy', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    const first = await post('/open-crate', { crateType: 'mystery' });
    const id = first.body.data.results[0].abilityId;
    await db.from('user_abilities').update({ level: 10, stars: null, mastery: null }).eq('user_id', userId);
    const profile = await request(app).get('/api/game/profile');
    expect(profile.body.data.abilities.find(a => a.ability_id === id)).toMatchObject({ stars: 5, mastery: 4, level: 9 });
    const res = await post('/open-crate', { crateType: 'mystery' });
    expect(res.body.data.results[0].maxedOut).toBe(true);
  });
});

describe('mastery', () => {
  it('fills XP from runs (capped by run time and total uses) and confirms with coins', async () => {
    await db.from('user_abilities').insert({ user_id: userId, ability_id: 'laser', level: 1, stars: 1, mastery: 0 });
    const run = { runId: '0'.repeat(32), score: 1000, wave: 3, enemiesKilled: 20, abilitiesUsed: 6,
      abilityUses: { laser: 40, not_real: 5, shield: 3 } };
    let res = await post('/save-score', run);
    expect(res.body.success).toBe(true);
    expect(res.body.data.mastery).toEqual([expect.objectContaining({ ability_id: 'laser', mastery_xp: 6, mastery_need: 10, ready: false })]);

    expect((await post('/upgrade-ability', { abilityId: 'laser' })).body.error).toMatch(/Usa ancora/);
    await post('/save-score', { ...run, abilitiesUsed: 20 });
    expect((await row('laser')).mastery_xp).toBe(10);

    const coins = (await me()).coins;
    res = await post('/upgrade-ability', { abilityId: 'laser' });
    expect(res.body.data).toMatchObject({ newLevel: 2, mastery: 1, coinsSpent: M.masteryCost(0, 'rare') });
    expect((await me()).coins).toBe(coins - M.masteryCost(0, 'rare'));
    expect(await row('laser')).toMatchObject({ mastery: 1, mastery_xp: 0, level: 2 });
  });

  it('stops at mastery 5', async () => {
    await db.from('user_abilities').insert({ user_id: userId, ability_id: 'laser', level: 10, stars: 5, mastery: 5 });
    expect((await post('/upgrade-ability', { abilityId: 'laser' })).body.error).toBe('Maestria già al massimo');
  });
});

describe('aura copies', () => {
  it('add stars, then coins at 5 stars', async () => {
    jest.spyOn(Math, 'random').mockReturnValue(0);
    let res = await post('/open-skin-crate', { crateType: 'stellar' });
    expect(res.body.success).toBe(true);
    const skinId = res.body.data.skinId;
    res = await post('/open-skin-crate', { crateType: 'stellar' });
    expect(res.body.data).toMatchObject({ alreadyOwned: true, stars: 2, starUp: true, coinsCompensation: 0 });
    await db.from('user_skins').update({ stars: 5 }).eq('user_id', userId).eq('skin_id', skinId);
    res = await post('/open-skin-crate', { crateType: 'stellar' });
    expect(res.body.data.coinsCompensation).toBe(M.MAXED_AURA_COINS[res.body.data.rarity]);
  });
});

describe('loadout sets', () => {
  it('saves 3 sets with known ids only and returns them with the profile', async () => {
    const res = await post('/loadouts', { sets: [
      { skin: 'aurora', abilities: ['laser', 'fake', 'shield', 'extra'] },
      'junk',
      { skin: 'nope', abilities: [] },
      { skin: 'aurora', abilities: ['laser'] }
    ] });
    expect(res.body.data.loadouts).toEqual([
      { skin: 'aurora', abilities: ['laser', null, 'shield'] },
      null,
      { skin: 'default', abilities: [null, null, null] }
    ]);
    const profile = await request(app).get('/api/game/profile');
    expect(profile.body.data.loadouts).toHaveLength(3);
    expect(profile.body.data.loadouts[0].skin).toBe('aurora');
  });
});

describe('save-score payouts (anti-farm)', () => {
  const { consumeRun } = require('../../lib/runSession');
  const fake = { runId: '0'.repeat(32), wave: 1, score: 2000000, enemiesKilled: 190, gemsCollected: 240,
    abilitiesUsed: 500, abilityUses: { laser: 999 } };

  it('pays nothing and gives no XP for a run shorter than 15 s', async () => {
    await db.from('user_abilities').insert({ user_id: userId, ability_id: 'laser', level: 1, stars: 1, mastery: 0 });
    consumeRun.mockResolvedValueOnce({ ok: true, elapsed: 2000 });
    const before = await me();
    const res = await post('/save-score', fake);
    expect(res.body.data).toMatchObject({ coinsEarned: 0, gemsEarned: 0, mastery: [] });
    const after = await me();
    expect([after.coins, after.gems]).toEqual([before.coins, before.gems]);
  });

  it('caps coins and gems by real time on a fake wave-1 run', async () => {
    consumeRun.mockResolvedValueOnce({ ok: true, elapsed: 20000 });
    const res = await post('/save-score', fake);
    expect(res.body.data.coinsEarned).toBeLessThanOrEqual(60 + 20 * 3);
    expect(res.body.data.gemsEarned).toBeLessThanOrEqual(4);
  });
});

describe('per-user lock shared by instances', () => {
  it('lets one holder at a time and frees on unlock', async () => {
    const a = await db.rpc('user_try_lock', { p_user_id: userId, p_token: 'a', p_ms: 5000 });
    const b = await db.rpc('user_try_lock', { p_user_id: userId, p_token: 'b', p_ms: 5000 });
    expect([a.data, b.data]).toEqual([true, false]);
    await db.rpc('user_unlock', { p_user_id: userId, p_token: 'b' }); // not the holder: no effect
    expect((await db.rpc('user_try_lock', { p_user_id: userId, p_token: 'c', p_ms: 5000 })).data).toBe(false);
    await db.rpc('user_unlock', { p_user_id: userId, p_token: 'a' });
    expect((await db.rpc('user_try_lock', { p_user_id: userId, p_token: 'c', p_ms: 5000 })).data).toBe(true);
  });

  it('serialises two different spending routes of the same player', async () => {
    const before = (await me()).gems;
    const [a, b] = await Promise.all([
      post('/open-crate', { crateType: 'mystery' }),
      post('/open-skin-crate', { crateType: 'stellar' })
    ]);
    expect(a.body.success && b.body.success).toBe(true);
    const spent = 10 + 5;
    const comp = (a.body.data.results[0].gemsCompensation || 0);
    expect((await me()).gems).toBe(before - spent + comp);
  });
});
