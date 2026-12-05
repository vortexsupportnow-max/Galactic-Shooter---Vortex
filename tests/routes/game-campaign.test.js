'use strict';

// Campaign: level data, unlock order, stars, one-time rewards and the checks
// on what the client reports (time, kills, parts, objective).

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));
jest.mock('../../lib/runSession', () => ({
  startRun: jest.fn().mockResolvedValue('0'.repeat(32)),
  consumeRun: jest.fn()
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
const { consumeRun } = require('../../lib/runSession');
const { createLocalClient } = require('../../db/localDb');
const C = require('../../lib/campaign');
const S = require('../../lib/season');
const gameRouter = require('../../routes/game');

let db, userId, app;
const realNow = S.clock.now;
const at = iso => { S.clock.now = () => new Date(iso).getTime(); };
afterAll(() => { S.clock.now = realNow; });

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
beforeEach(async () => {
  db = createLocalClient(null);
  getDB.mockReturnValue(db);
  await db.from('users').insert({ nickname: 'Tester', password_hash: 'x' });
  const { data } = await db.from('users').select('id').eq('nickname', 'Tester').single();
  userId = data.id;
  consumeRun.mockReset();
  consumeRun.mockResolvedValue({ ok: true, elapsed: 600000 });
  at('2026-12-15T10:00:00Z');   // Chapter 1 only
});

const post = (path, body = {}) => request(app).post(`/api/game${path}`).send(body);
const get = path => request(app).get(`/api/game${path}`);
const RUN = '0'.repeat(32);
// A clean completion of a level: no life lost, inside par
const win = (levelId, extra = {}) => {
  const lv = C.LEVELS.get(levelId);
  const timeMs = lv.objective.type === 'survive' ? lv.objective.ms : Math.max(C.levelMinMs(lv), 60000);
  const kills = lv.objective.type === 'kills' ? lv.objective.count : 40;
  const parts = lv.objective.type === 'parts' ? lv.objective.count : 0;
  const escortHp = lv.objective.type === 'escort' ? Math.ceil(lv.objective.hp / 2) : undefined;
  return post('/campaign/complete', { levelId, runId: RUN, timeMs, livesLost: 0, kills, parts, escortHp, ...extra });
};

describe('campaign data', () => {
  it('has unique level ids, valid objectives and a boss as the last step of boss levels', () => {
    const all = C.CHAPTERS.flatMap(ch => ch.levels);
    expect(all.length).toBeGreaterThanOrEqual(8);
    expect(new Set(all.map(l => l.id)).size).toBe(all.length);
    for (const lv of all) {
      expect(['clear', 'boss', 'kills', 'parts', 'survive', 'race', 'escort']).toContain(lv.objective.type);
      if (lv.objective.type === 'race') expect(lv.objective.ms).toBeGreaterThan(lv.par * 1000);
      if (lv.objective.type === 'escort') expect(lv.objective.hp).toBeGreaterThan(0);
      if (lv.ship) expect(lv.ship).toBe('mp01');
      expect(C.CHARACTERS[lv.giver]).toBeDefined();
      for (const [who] of [...lv.before, ...lv.after]) expect(C.CHARACTERS[who]).toBeDefined();
      if (lv.objective.type === 'boss') expect(lv.steps[lv.steps.length - 1].boss).toBeTruthy();
      expect(lv.par * 1000).toBeGreaterThan(C.levelMinMs(lv));
    }
  });
});

describe('GET /campaign', () => {
  it('opens only the first level for a new player and describes rewards', async () => {
    const res = await get('/campaign');
    expect(res.body.success).toBe(true);
    const levels = res.body.data.chapters[0].levels;
    expect(levels[0].unlocked).toBe(true);
    expect(levels[1].unlocked).toBe(false);
    expect(levels[0].stars).toBe(0);
    expect(levels[0].rewards.clear[0].description).toMatch(/MONETE/);
    expect(res.body.data.characters.irina.name).toMatch(/IRINA/);
  });
});

describe('POST /campaign/complete', () => {
  it('pays the first clear once, then only better stars', async () => {
    let res = await win('c1_l1', { livesLost: 1 });
    expect(res.body.success).toBe(true);
    expect(res.body.data.stars).toBe(1);
    expect(res.body.data.firstClear).toBe(true);
    expect((await user()).coins).toBe(600);

    res = await win('c1_l1', { livesLost: 1 });
    expect(res.body.data.rewards).toHaveLength(0);
    expect((await user()).coins).toBe(600);

    res = await win('c1_l1');
    expect(res.body.data.stars).toBe(3);
    expect(res.body.data.rewards.map(r => r.type)).toEqual(['gems']);
    expect((await user()).gems).toBe(10);
    expect((await user()).campaign.stars.c1_l1).toBe(3);

    res = await win('c1_l1');
    expect(res.body.data.rewards).toHaveLength(0);
  });

  it('gives 2 stars without a life lost but over par', async () => {
    const res = await win('c1_l1', { timeMs: 200000 });
    expect(res.body.data.stars).toBe(2);
  });

  it('keeps levels locked until the previous one is done', async () => {
    let res = await win('c1_l2');
    expect(res.body.success).toBe(false);
    await win('c1_l1');
    res = await win('c1_l2');
    expect(res.body.success).toBe(true);
    const levels = (await get('/campaign')).body.data.chapters[0].levels;
    expect(levels[2].unlocked).toBe(true);
    expect(levels[3].unlocked).toBe(false);
  });

  it('refuses runs that are faster than real time or than the level allows', async () => {
    consumeRun.mockResolvedValue({ ok: true, elapsed: 20000 });
    let res = await win('c1_l1', { timeMs: 90000 });
    expect(res.body.success).toBe(false);
    consumeRun.mockResolvedValue({ ok: true, elapsed: 5000 });
    res = await win('c1_l1', { timeMs: 5000 });
    expect(res.body.success).toBe(false);
    expect((await user()).coins).toBe(0);
  });

  it('refuses a used run id', async () => {
    consumeRun.mockResolvedValue({ ok: false, error: 'Partita già salvata o non valida.' });
    const res = await win('c1_l1');
    expect(res.body.success).toBe(false);
  });

  it('checks the objective numbers', async () => {
    await win('c1_l1');
    let res = await win('c1_l2', { parts: 2 });
    expect(res.body.success).toBe(false);
    res = await win('c1_l2', { parts: 999 });
    expect(res.body.success).toBe(false);
    res = await win('c1_l2');
    expect(res.body.success).toBe(true);

    res = await win('c1_l3', { kills: 59 });
    expect(res.body.success).toBe(false);
    consumeRun.mockResolvedValue({ ok: true, elapsed: 60000 });
    res = await win('c1_l3', { kills: 500 });
    expect(res.body.success).toBe(false);
  });

  it('refuses a lost level and unknown levels', async () => {
    expect((await win('c1_l1', { livesLost: 3 })).body.success).toBe(false);
    expect((await post('/campaign/complete', { levelId: 'nope', runId: RUN, timeMs: 60000, livesLost: 0, kills: 0, parts: 0 })).body.success).toBe(false);
  });

  it('reports the chapter as complete on the last first clear and grants the finale aura', async () => {
    const levels = C.CHAPTERS[0].levels;
    let res;
    for (const lv of levels) {
      consumeRun.mockResolvedValue({ ok: true, elapsed: 600000 });
      res = await win(lv.id);
      expect(res.body.success).toBe(true);
    }
    expect(res.body.data.chapterComplete).toBe(true);
    const { data: skins } = await db.from('user_skins').select('skin_id').eq('user_id', userId);
    expect(skins.map(s => s.skin_id)).toContain('br_binary_star');
    const { data: abilities } = await db.from('user_abilities').select('ability_id').eq('user_id', userId);
    expect(abilities.map(a => a.ability_id).sort()).toEqual(['black_hole', 'time_warp']);
  });
});

describe('Chapter 2 (MEZZANOTTE)', () => {
  const clearChapter1 = async () => {
    for (const lv of C.CHAPTERS[0].levels) expect((await win(lv.id)).body.success).toBe(true);
  };

  it('is listed without its story and stays shut before 28 Dec, even with Chapter 1 done', async () => {
    await clearChapter1();
    const ch2 = (await get('/campaign')).body.data.chapters[1];
    expect(ch2.open).toBe(false);
    expect(ch2.opensAt).toBe('2026-12-27T23:00:00.000Z');
    expect(ch2.intro).toBe('');
    expect(ch2.levels[0].before).toBeUndefined();
    expect(ch2.levels[0].unlocked).toBe(false);
    expect((await win('c2_l1')).body.success).toBe(false);
  });

  it('opens on 28 Dec only after the Chapter 1 finale', async () => {
    at('2026-12-28T09:00:00Z');
    expect((await get('/campaign')).body.data.chapters[1].levels[0].unlocked).toBe(false);
    expect((await win('c2_l1')).body.success).toBe(false);
    await clearChapter1();
    const ch2 = (await get('/campaign')).body.data.chapters[1];
    expect(ch2.open).toBe(true);
    expect(ch2.levels[0].before.length).toBeGreaterThan(0);
    expect(ch2.levels[0].unlocked).toBe(true);
    expect(ch2.levels.find(l => l.id === 'c2_l2').ship).toBe('mp01');
  });

  it('checks the clock of race levels and the escort of escort levels', async () => {
    at('2026-12-28T09:00:00Z');
    await clearChapter1();
    for (const id of ['c2_l1', 'c2_l2']) expect((await win(id)).body.success).toBe(true);
    // escort: the ship must still be flying
    expect((await win('c2_l3', { escortHp: 0 })).body.success).toBe(false);
    expect((await win('c2_l3', { escortHp: 99999 })).body.success).toBe(false);
    expect((await win('c2_l3')).body.success).toBe(true);
    // race: over the clock = failed
    const race = C.LEVELS.get('c2_l4');
    expect((await win('c2_l4', { timeMs: race.objective.ms + 1 })).body.success).toBe(false);
    expect((await win('c2_l4', { timeMs: race.objective.ms - 1000 })).body.success).toBe(true);
  });

  it('pays Nuke mid-chapter and God Mode at the finale', async () => {
    at('2026-12-28T09:00:00Z');
    await clearChapter1();
    let res;
    for (const lv of C.CHAPTERS[1].levels) {
      res = await win(lv.id);
      expect(res.body.success).toBe(true);
    }
    expect(res.body.data.chapterComplete).toBe(true);
    const { data: abilities } = await db.from('user_abilities').select('ability_id').eq('user_id', userId);
    expect(abilities.map(a => a.ability_id).sort()).toEqual(['black_hole', 'god_mode', 'nuke', 'time_warp']);
    const { data: skins } = await db.from('user_skins').select('skin_id').eq('user_id', userId);
    for (const id of ['br_binary_star', 'br_eternal_nemesis', 'br_void_wraith', 'br_nova_crown', 'br_singularity']) {
      expect(skins.map(s => s.skin_id)).toContain(id);
    }
  });
});

describe('locked abilities', () => {
  const rewardIds = list => (list || []).filter(r => r.type === 'ability').map(r => r.abilityId);

  it('are each the reward of a campaign level or the last task of a chain', () => {
    const given = new Set();
    for (const lv of C.LEVELS.values()) for (const id of [...rewardIds(lv.rewards.clear), ...rewardIds(lv.rewards.perfect)]) given.add(id);
    for (const t of Object.values(C.TASKS)) for (const step of t.chain) for (const id of rewardIds(step.rewards)) given.add(id);
    for (const id of Object.keys(C.LOCKED_ABILITIES)) expect(given.has(id)).toBe(true);
    for (const id of given) expect(C.LOCKED_ABILITIES[id]).toBeDefined();
  });

  it('never come out of crates, the wheel or the streak', async () => {
    await db.from('users').update({ gems: 100000, free_void_crates: 0 }).eq('id', userId);
    for (let i = 0; i < 40; i++) expect((await post('/open-crate', { crateType: 'void' })).body.success).toBe(true);
    for (let i = 0; i < 30; i++) {
      await db.from('users').update({ last_wheel_spin_at: null, bonus_wheel_spins: 1 }).eq('id', userId);
      await post('/spin-wheel');
    }
    const { data: owned } = await db.from('user_abilities').select('ability_id').eq('user_id', userId);
    expect(owned.length).toBeGreaterThan(0);
    for (const a of owned) expect(C.LOCKED_ABILITIES[a.ability_id]).toBeUndefined();
  });
});

describe('tasks (Bullone, Kira)', () => {
  const run = (extra = {}) => post('/save-score', { runId: RUN, score: 1000, wave: 12, enemiesKilled: 120, gemsCollected: 0, ...extra });
  const tasks = async () => (await get('/campaign')).body.data.tasks;

  it('stay locked until the character is met in the campaign', async () => {
    let t = await tasks();
    expect(t.bullone.unlocked).toBe(false);
    expect(t.bullone.unlockAfter.id).toBe('c1_l2');
    await run({ parts: 3 });
    expect(((await user()).campaign.tasks || {}).bullone).toBeUndefined();
    expect((await post('/campaign/claim-task', { giver: 'bullone' })).body.success).toBe(false);
    expect((await get('/profile')).body.data.parts_hunt).toBe(false);
  });

  it('advance with classic runs and pay once when claimed', async () => {
    await win('c1_l1'); await win('c1_l2');
    expect((await get('/profile')).body.data.parts_hunt).toBe(true);
    await run({ parts: 2 });
    let t = await tasks();
    expect(t.bullone.unlocked).toBe(true);
    expect(t.bullone.current.progress).toBe(2);
    expect(t.kira.unlocked).toBe(false);
    expect((await post('/campaign/claim-task', { giver: 'bullone' })).body.success).toBe(false);

    await run({ parts: 5 });
    t = await tasks();
    expect(t.bullone.current.progress).toBe(3); // capped at the target
    const coins = (await user()).coins;
    const res = await post('/campaign/claim-task', { giver: 'bullone' });
    expect(res.body.success).toBe(true);
    expect(res.body.data.done).toMatch(/materiale/);
    expect((await user()).coins).toBe(coins + 1500);
    t = await tasks();
    expect(t.bullone.index).toBe(1);
    expect(t.bullone.current.type).toBe('wave');
    expect(t.bullone.current.progress).toBe(0);
    expect((await post('/campaign/claim-task', { giver: 'bullone' })).body.success).toBe(false);

    // wave tasks keep the best single run
    await run({ wave: 8 });
    await run({ wave: 11 });
    await run({ wave: 9 });
    expect((await tasks()).bullone.current.progress).toBe(10);
  });

  it('count only known boss ids, at most one per boss wave', async () => {
    await win('c1_l1'); await win('c1_l2'); await win('c1_l3');
    // Kira: k1 = 400 kills
    await run({ enemiesKilled: 400 });
    expect((await post('/campaign/claim-task', { giver: 'kira' })).body.success).toBe(true);
    // k2 = the Hive Queen (mega0)
    await run({ wave: 12, bossKills: ['mega0', 'mega0', 'mega0'] }); // 3 kills in 2 boss waves: dropped
    expect((await tasks()).kira.current.progress).toBe(0);
    await run({ wave: 12, bossKills: ['fake', 'mega1'] });
    expect((await tasks()).kira.current.progress).toBe(0);
    await run({ wave: 12, bossKills: ['classic', 'mega0'] });
    const t = await tasks();
    expect(t.kira.current.progress).toBe(1);
    expect(t.kira.current.bossName).toMatch(/REGINA/);
  });

  it('drop implausible part counts', async () => {
    await win('c1_l1'); await win('c1_l2');
    await run({ wave: 4, parts: 50 });
    expect((await tasks()).bullone.current.progress).toBe(0);
  });
});
