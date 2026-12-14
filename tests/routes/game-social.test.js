'use strict';

// "Batti il mio record" share links and the RAID LUNARE community boss.

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
const { createLocalClient } = require('../../db/localDb');
const S = require('../../lib/season');
const R = require('../../lib/raid');
const gameRouter = require('../../routes/game');
const leaderboardRouter = require('../../routes/leaderboard');

let db, app, current;
const ids = {};
const realNow = S.clock.now;
let nowMs;
const at = iso => { nowMs = Date.parse(iso); S.clock.now = () => nowMs; };
const later = ms => { nowMs += ms; };
afterAll(() => { S.clock.now = realNow; });

beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { userId: ids[current], nickname: current }; next(); });
  app.use('/api/game', gameRouter);
  app.use('/api/leaderboard', leaderboardRouter);
});
beforeEach(async () => {
  db = createLocalClient(null);
  getDB.mockReturnValue(db);
  for (const nick of ['Anna', 'Bruno', 'Carla']) {
    const { data } = await db.from('users').insert({ nickname: nick, password_hash: 'x' }).select('id').single();
    ids[nick] = data.id;
  }
  current = 'Anna';
  at('2026-12-21T10:00:00Z'); // a Monday
});

const as = nick => { current = nick; };
const post = (path, body = {}) => request(app).post(`/api/game${path}`).send(body);
const get = path => request(app).get(`/api/game${path}`);

async function classicRun(score, wave = 6, extra = {}) {
  const start = await post('/start-run');
  await db.from('users').update({ run_started_at: new Date(Date.now() - 20 * 60000).toISOString() }).eq('id', ids[current]);
  return post('/save-score', { runId: start.body.data.runId, score, wave, enemiesKilled: 40, ...extra });
}

describe('share links: classic', () => {
  it('needs a saved run, and sharing the same run twice gives the same code', async () => {
    expect((await post('/challenge/create', { from: 'classic' })).body.success).toBe(false);
    await classicRun(12345);
    const a = await post('/challenge/create', { from: 'classic' });
    const b = await post('/challenge/create', { from: 'classic' });
    expect(a.body.data.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(b.body.data.code).toBe(a.body.data.code);
  });

  it('files the friend\'s runs on the challenge board, best score kept', async () => {
    await classicRun(12345);
    const { code } = (await post('/challenge/create', { from: 'classic' })).body.data;

    const preview = await request(app).get(`/api/leaderboard/challenge?code=${code.toLowerCase()}`);
    expect(preview.body.data).toMatchObject({ nickname: 'Anna', score: 12345, kind: 'classic', players: 1 });

    as('Bruno');
    let run = await classicRun(9000, 5, { challenge: code });
    expect(run.body.data.challenge).toMatchObject({ rank: 2, total: 2, beaten: false, target: 12345 });
    run = await classicRun(20000, 7, { challenge: code });
    expect(run.body.data.challenge).toMatchObject({ rank: 1, beaten: true, best: 20000 });
    await classicRun(100, 1, { challenge: code });

    const view = await get(`/challenge?code=${code}`);
    expect(view.body.data.board.map(r => [r.nickname, r.score, r.owner])).toEqual([['Bruno', 20000, false], ['Anna', 12345, true]]);
    expect(view.body.data.me).toEqual({ rank: 1, score: 20000 });
    expect(view.body.data.mine).toBe(false);
  });

  it('a bad or unknown code never breaks the save', async () => {
    expect((await classicRun(500, 2, { challenge: 'nope!' })).body.success).toBe(true);
    expect((await classicRun(500, 2, { challenge: 'ZZZZZZ' })).body.data.challenge).toBeNull();
    expect((await get('/challenge?code=ZZZZZZ')).body.success).toBe(false);
  });
});

describe('share links: daily challenge replay', () => {
  async function dailyRun(score) {
    const start = await post('/daily/start');
    later(6 * 60000);
    return post('/daily/finish', { runId: start.body.data.runId, score, wave: 12, kills: 100 });
  }

  it('replays the same day for everyone, with time checks', async () => {
    expect((await post('/challenge/create', { from: 'daily' })).body.success).toBe(false);
    await dailyRun(80000);
    const { code } = (await post('/challenge/create', { from: 'daily' })).body.data;

    at('2026-12-24T10:00:00Z'); // days later it is still the same challenge
    as('Carla');
    const view = await get(`/challenge?code=${code}`);
    expect(view.body.data.kind).toBe('daily');
    expect(view.body.data.daily.day).toBe('2026-12-21');

    const start = await post('/challenge/start', { code });
    // too fast for 12 waves
    later(5000);
    let fin = await post('/challenge/finish', { code, runId: start.body.data.runId, score: 90000, wave: 12, kills: 100 });
    expect(fin.body.success).toBe(false);
    // and the id is spent
    fin = await post('/challenge/finish', { code, runId: start.body.data.runId, score: 90000, wave: 12, kills: 100 });
    expect(fin.body.error).toMatch(/già salvata/);

    const again = await post('/challenge/start', { code });
    later(6 * 60000);
    fin = await post('/challenge/finish', { code, runId: again.body.data.runId, score: 90000, wave: 12, kills: 100 });
    expect(fin.body.data).toMatchObject({ rank: 1, total: 2, beaten: true });
    expect((await post('/challenge/finish', { code, runId: again.body.data.runId, score: 1, wave: 1, kills: 0 })).body.success).toBe(false);
  });

  it('pays nothing', async () => {
    await dailyRun(80000);
    const { code } = (await post('/challenge/create', { from: 'daily' })).body.data;
    as('Bruno');
    const before = (await db.from('users').select('coins, gems').eq('id', ids.Bruno).single()).data;
    const start = await post('/challenge/start', { code });
    later(6 * 60000);
    await post('/challenge/finish', { code, runId: start.body.data.runId, score: 1000, wave: 12, kills: 10 });
    const after = (await db.from('users').select('coins, gems').eq('id', ids.Bruno).single()).data;
    expect(after).toEqual(before);
  });
});

describe('RAID LUNARE', () => {
  async function attempt(damage, waitMs = 60000) {
    const start = await post('/raid/start');
    if (!start.body.success) return start;
    later(waitMs);
    return post('/raid/finish', { runId: start.body.data.runId, damage });
  }

  it('creates the week with the boss of the rotation and HP from the active players', async () => {
    const res = await get('/raid');
    expect(res.body.data).toMatchObject({
      week: '2026-12-21', boss: R.bossFor('2026-12-21'), hp: R.hpFor(3), damage: 0, defeated: false, attemptsLeft: 3
    });
    expect(R.hpFor(3)).toBe(R.MIN_PLAYERS * R.DAMAGE_PER_PLAYER);
    expect(R.weekOf(Date.parse('2026-12-27T22:30:00Z'))).toBe('2026-12-21'); // Sunday 23:30 in Italy
    expect(R.weekOf(Date.parse('2026-12-27T23:30:00Z'))).toBe('2026-12-28'); // Monday 00:30 in Italy
  });

  it('limits the attempts per Italian day, abandoned ones included', async () => {
    await post('/raid/start'); // abandoned
    expect((await attempt(1000)).body.data).toMatchObject({ damage: 1000, myDamage: 1000, attemptsLeft: 1 });
    expect((await attempt(500)).body.data.attemptsLeft).toBe(0);
    const fourth = await post('/raid/start');
    expect(fourth.body.success).toBe(false);
    expect(fourth.body.error).toMatch(/tentativi/);
    at('2026-12-21T23:30:00Z'); // 00:30 in Italy: a new day
    expect((await attempt(200)).body.data.myDamage).toBe(1700);
  });

  it('refuses damage the elapsed time cannot explain, and double submits', async () => {
    const start = await post('/raid/start');
    later(10000);
    const res = await post('/raid/finish', { runId: start.body.data.runId, damage: R.maxDamage(10000) + 1 });
    expect(res.body.error).toMatch(/non plausibili/);
    const again = await post('/raid/finish', { runId: start.body.data.runId, damage: 1 });
    expect(again.body.success).toBe(false);
    expect((await get('/raid')).body.data.damage).toBe(0);
  });

  it('everyone\'s damage fills one bar; badges for a fallen boss after the week', async () => {
    await get('/raid');
    await db.from('raid_weeks').update({ hp: 10000 }).eq('week', '2026-12-21');
    expect((await attempt(6000)).body.data.defeated).toBe(false);
    as('Bruno');
    const hit = await attempt(5000);
    expect(hit.body.data).toMatchObject({ defeated: true, communityDamage: 10000, rank: 2 });
    as('Carla');
    await post('/raid/start'); // no damage: no prize

    // nothing to claim while the week runs
    as('Anna');
    expect((await get('/raid')).body.data.prizes).toEqual([]);

    at('2026-12-28T10:00:00Z');
    const view = (await get('/raid')).body.data;
    expect(view.week).toBe('2026-12-28');
    expect(view.boss.id).not.toBe(R.bossFor('2026-12-21').id);
    expect(view.prizes).toHaveLength(1);
    expect(view.prizes[0].rank).toBe(1);

    const claim = await post('/raid/claim');
    expect(claim.body.data.rewards.map(r => r.badgeId)).toEqual(['raid', 'raid_top', 'raid_mvp']);
    expect((await post('/raid/claim')).body.data.rewards).toEqual([]);
    const anna = (await db.from('users').select('badges, coins, gems').eq('id', ids.Anna).single()).data;
    expect(anna.badges).toEqual(['raid', 'raid_top', 'raid_mvp']);
    expect(anna.coins).toBe(0);

    as('Bruno');
    expect((await post('/raid/claim')).body.data.rewards.map(r => r.badgeId)).toEqual(['raid', 'raid_top']);
    as('Carla');
    expect((await post('/raid/claim')).body.data.rewards).toEqual([]);
  });

  it('no prizes when the boss survives the week', async () => {
    await attempt(3000);
    at('2026-12-28T10:00:00Z');
    expect((await get('/raid')).body.data.prizes).toEqual([]);
  });

  it('guests fight but are not on the board', async () => {
    await db.from('users').update({ is_guest: true }).eq('id', ids.Anna);
    await attempt(3000);
    as('Bruno');
    await attempt(1000);
    const view = (await get('/raid')).body.data;
    expect(view.damage).toBe(4000);
    expect(view.board.map(r => r.nickname)).toEqual(['Bruno']);
  });
});
