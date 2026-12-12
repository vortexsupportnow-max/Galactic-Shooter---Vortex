'use strict';

// Sfida del giorno: the same challenge for everyone, one ranked attempt a
// day, time/score checks on the result, participation and ranking prizes.

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
const { createLocalClient } = require('../../db/localDb');
const D = require('../../lib/daily');
const S = require('../../lib/season');
const gameRouter = require('../../routes/game');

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
});
beforeEach(async () => {
  db = createLocalClient(null);
  getDB.mockReturnValue(db);
  for (const nick of ['Anna', 'Bruno', 'Carla', 'Dario']) {
    await db.from('users').insert({ nickname: nick, password_hash: 'x' });
    const { data } = await db.from('users').select('id').eq('nickname', nick).single();
    ids[nick] = data.id;
  }
  current = 'Anna';
  at('2026-12-15T10:00:00Z');
});

const as = nick => { current = nick; };
const post = (path, body = {}) => request(app).post(`/api/game${path}`).send(body);
const get = path => request(app).get(`/api/game${path}`);
const user = async nick => (await db.from('users').select('*').eq('id', ids[nick]).single()).data;

// Plays the ranked attempt of the current player: start, wait, finish
async function play(score, { wave = 12, waitMs = 6 * 60 * 1000, kills = 150 } = {}) {
  const start = await post('/daily/start');
  expect(start.body.data.ranked).toBe(true);
  later(waitMs);
  return post('/daily/finish', { runId: start.body.data.runId, score, wave, kills });
}

describe('the challenge of the day', () => {
  test('is the same for everyone on a day and changes the next day', () => {
    const a = D.challengeFor('2026-12-15');
    expect(D.challengeFor('2026-12-15')).toEqual(a);
    expect(a.modifiers).toHaveLength(2);
    expect(a.loadout).toHaveLength(3);
    const ids = D.MODIFIERS.filter(m => a.modifiers.some(x => x.id === m.id));
    expect(ids[0].group).not.toBe(ids[1].group);
    const days = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'].map(d => JSON.stringify(D.challengeFor(d)));
    expect(new Set(days).size).toBe(4);
  });

  test('never hands out an ability that is locked behind the campaign', () => {
    const C = require('../../lib/campaign');
    for (const pool of D.LOADOUT_POOLS) for (const id of pool) expect(C.LOCKED_ABILITIES[id]).toBeUndefined();
  });

  test('GET /daily describes the day: modifiers, loadout, empty board, prizes', async () => {
    const res = await get('/daily');
    expect(res.body.success).toBe(true);
    const d = res.body.data;
    expect(d.day).toBe('2026-12-15');
    expect(d.waves).toBe(D.DAILY_WAVES);
    expect(d.modifiers.map(m => m.id)).toEqual(D.challengeFor('2026-12-15').modifiers.map(m => m.id));
    expect(d.board).toEqual([]);
    expect(d.me).toBeNull();
    expect(d.prizes).toEqual([]);
    expect(d.rankPrizes).toHaveLength(3);
    expect(d.msLeft).toBe(Date.parse('2026-12-15T23:00:00Z') - Date.parse('2026-12-15T10:00:00Z'));
  });

  test('the Italian day decides: 23:30 UTC is already tomorrow', async () => {
    at('2026-12-15T23:30:00Z');
    expect((await get('/daily')).body.data.day).toBe('2026-12-16');
  });
});

describe('attempts', () => {
  test('the first start is ranked, the next ones are practice', async () => {
    const first = await post('/daily/start');
    expect(first.body.data.ranked).toBe(true);
    expect(first.body.data.runId).toMatch(/^[0-9a-f]{32}$/);
    const again = await post('/daily/start');
    expect(again.body.data).toEqual({ ranked: false, day: '2026-12-15' });
  });

  test('an abandoned attempt still uses up the day', async () => {
    await post('/daily/start');
    const res = await get('/daily');
    expect(res.body.data.me).toEqual({ started: true, finished: false, score: null, wave: 0 });
    expect((await post('/daily/start')).body.data.ranked).toBe(false);
  });

  test('a new day gives a new ranked attempt', async () => {
    await play(1000);
    at('2026-12-16T10:00:00Z');
    expect((await post('/daily/start')).body.data.ranked).toBe(true);
  });

  test('finishing pays the participation prize and gives the rank', async () => {
    const before = await user('Anna');
    const res = await play(50000);
    expect(res.body.success).toBe(true);
    expect(res.body.data.rank).toBe(1);
    expect(res.body.data.total).toBe(1);
    expect((await user('Anna')).coins).toBe(before.coins + 200);
    const me = (await get('/daily')).body.data.me;
    expect(me).toMatchObject({ finished: true, score: 50000, wave: 12, rank: 1, total: 1 });
  });

  test('a result can be saved only once', async () => {
    const start = await post('/daily/start');
    later(6 * 60 * 1000);
    const body = { runId: start.body.data.runId, score: 1000, wave: 12, kills: 100 };
    expect((await post('/daily/finish', body)).body.success).toBe(true);
    const twice = await post('/daily/finish', body);
    expect(twice.body.success).toBe(false);
    expect((await user('Anna')).coins).toBe(200);
  });
});

describe('anti-cheat on the result', () => {
  test('too fast for the waves reached', async () => {
    const res = await play(1000, { waitMs: 10 * 1000 });
    expect(res.body.success).toBe(false);
    expect(res.body.error).toMatch(/troppo veloce/);
  });

  test('more waves than the challenge has', async () => {
    const res = await play(1000, { wave: D.DAILY_WAVES + 1 });
    expect(res.body.success).toBe(false);
  });

  test('implausible score or kills', async () => {
    expect((await play(12 * 2000000 + 1)).body.success).toBe(false);
    as('Bruno');
    expect((await play(1000, { kills: 12 * 90 + 1 })).body.success).toBe(false);
  });

  test('a run saved after more than an hour has expired', async () => {
    const res = await play(1000, { waitMs: D.MAX_RUN_MS + 1000 });
    expect(res.body.success).toBe(false);
    expect(res.body.error).toMatch(/scaduta/);
  });

  test('an unknown or foreign run id is refused', async () => {
    const start = await post('/daily/start');
    later(6 * 60 * 1000);
    as('Bruno');
    const res = await post('/daily/finish', { runId: start.body.data.runId, score: 1, wave: 12, kills: 1 });
    expect(res.body.success).toBe(false);
    expect((await post('/daily/finish', { runId: 'nope', score: 1, wave: 1, kills: 1 })).body.success).toBe(false);
  });
});

describe('ranking and prizes', () => {
  async function dayOfFour() {
    as('Anna'); await play(30000);
    as('Bruno'); await play(90000);
    as('Carla'); await play(60000);
    as('Dario'); await play(10000);
  }

  test('the board lists the best scores first, with my row marked', async () => {
    await dayOfFour();
    as('Carla');
    const d = (await get('/daily')).body.data;
    expect(d.board.map(r => r.nickname)).toEqual(['Bruno', 'Carla', 'Anna', 'Dario']);
    expect(d.board.find(r => r.me).nickname).toBe('Carla');
    expect(d.me).toMatchObject({ rank: 2, total: 4 });
  });

  test('a tie goes to who finished first', async () => {
    as('Anna'); await play(5000);
    as('Bruno'); await play(5000);
    as('Bruno');
    expect((await get('/daily')).body.data.me.rank).toBe(2);
  });

  test('ranking prizes are claimable the next days, once', async () => {
    await dayOfFour();
    as('Bruno');
    expect((await get('/daily')).body.data.prizes).toEqual([]);   // not before the day ends
    at('2026-12-16T09:00:00Z');
    const d = (await get('/daily')).body.data;
    expect(d.prizes).toHaveLength(1);
    expect(d.prizes[0]).toMatchObject({ day: '2026-12-15', rank: 1, total: 4 });

    const before = await user('Bruno');
    const claim = await post('/daily/claim');
    expect(claim.body.success).toBe(true);
    expect(claim.body.data.results).toEqual([{ day: '2026-12-15', rank: 1, total: 4 }]);
    const after = await user('Bruno');
    expect(after.gems).toBe(before.gems + 50);
    expect(after.free_void_crates).toBe(before.free_void_crates + 1);

    const again = await post('/daily/claim');
    expect(again.body.data.rewards).toEqual([]);
    expect((await user('Bruno')).gems).toBe(after.gems);
  });

  test('prize tiers: 1st, 2nd–3rd, 4th–10th, then nothing', () => {
    expect(D.rankRewards(1)).toEqual([{ type: 'gems', amount: 50 }, { type: 'crate', crateType: 'void', amount: 1 }]);
    expect(D.rankRewards(3)).toEqual([{ type: 'gems', amount: 30 }, { type: 'crate', crateType: 'mystery', amount: 1 }]);
    expect(D.rankRewards(10)).toEqual([{ type: 'gems', amount: 15 }]);
    expect(D.rankRewards(11)).toEqual([]);
  });

  test('prizes expire after a week', async () => {
    await play(1000);
    at('2026-12-23T10:00:00Z');
    expect((await get('/daily')).body.data.prizes).toEqual([]);
  });

  test('an unfinished attempt wins nothing', async () => {
    await post('/daily/start');
    at('2026-12-16T10:00:00Z');
    expect((await get('/daily')).body.data.prizes).toEqual([]);
  });
});

describe('classifica generale and streak', () => {
  it('numbers the challenge from the relaunch day', () => {
    expect(D.dayNumber('2026-12-11')).toBe(1);
    expect(D.challengeFor('2026-12-15').number).toBe(5);
  });

  it('gives 100 points to the winner and less down the table', () => {
    expect(D.leaguePoints(1, 4)).toBe(100);
    expect(D.leaguePoints(4, 4)).toBe(25);
    expect(D.leaguePoints(200, 200)).toBe(1);
    expect(D.leaguePoints(1, 0)).toBe(0);
  });

  it('sums league points over the days and ranks the week', async () => {
    // day 1: Anna 1st, Bruno 2nd
    as('Anna'); await play(9000);
    as('Bruno'); await play(5000);
    // day 2: Bruno 1st, Anna 2nd, Carla 3rd
    at('2026-12-16T10:00:00Z');
    as('Bruno'); await play(8000);
    as('Anna'); await play(7000);
    as('Carla'); await play(1000);

    as('Carla');
    const res = await get('/daily/league?range=week');
    expect(res.body.success).toBe(true);
    const { board, me, players } = res.body.data;
    expect(players).toBe(3);
    // Anna 100 + 67 = 167, Bruno 50 + 100 = 150, Carla 34
    expect(board.map(r => [r.nickname, r.points, r.wins])).toEqual([['Anna', 167, 1], ['Bruno', 150, 1], ['Carla', 34, 0]]);
    expect(me).toMatchObject({ nickname: 'Carla', rank: 3, days: 1 });
  });

  it('leaves out days older than the week', async () => {
    as('Anna'); await play(9000);
    at('2026-12-23T10:00:00Z');
    as('Bruno'); await play(5000);
    const week = (await get('/daily/league?range=week')).body.data;
    expect(week.board.map(r => r.nickname)).toEqual(['Bruno']);
    const all = (await get('/daily/league?range=all')).body.data;
    expect(all.board.map(r => r.nickname).sort()).toEqual(['Anna', 'Bruno']);
  });

  it('counts the played-days streak', async () => {
    as('Anna');
    await play(1000);
    at('2026-12-16T10:00:00Z'); await play(1000);
    at('2026-12-17T10:00:00Z');
    let stats = (await get('/daily')).body.data.stats;
    expect(stats).toEqual({ current: 2, best: 2, played: 2 });
    at('2026-12-19T10:00:00Z');
    stats = (await get('/daily')).body.data.stats;
    expect(stats.current).toBe(0);
    expect(stats.best).toBe(2);
  });
});

describe('public daily board (GET /api/leaderboard/daily)', () => {
  const lbApp = express().use('/api/leaderboard', require('../../routes/leaderboard'));
  const lb = q => request(lbApp).get(`/api/leaderboard/daily${q}`);

  it('shows today\'s top players and the challenge, without user ids', async () => {
    as('Anna'); await play(9000);
    as('Bruno'); await play(5000);
    const res = await lb('');
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ day: '2026-12-15', number: 5, total: 2 });
    expect(res.body.data.board.map(r => r.nickname)).toEqual(['Anna', 'Bruno']);
    expect(res.body.data.modifiers).toHaveLength(2);
    expect(JSON.stringify(res.body)).not.toMatch(/user_id/);
  });

  it('serves yesterday and refuses future days', async () => {
    as('Anna'); await play(9000);
    at('2026-12-16T10:00:00Z');
    const y = await lb('?day=yesterday');
    expect(y.body.data.day).toBe('2026-12-15');
    expect(y.body.data.board).toHaveLength(1);
    expect((await lb('?day=2026-12-17')).body.success).toBe(false);
    expect((await lb('?day=2020-01-01')).body.success).toBe(false);
  });
});
