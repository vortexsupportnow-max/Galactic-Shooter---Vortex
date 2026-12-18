'use strict';

// "Scheda pilota": cosmetic title / frame / emblem.

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
const { createLocalClient } = require('../../db/localDb');
const gameRouter = require('../../routes/game');
const leaderboardRouter = require('../../routes/leaderboard');

let db, app, userId;

beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use((req, _res, next) => { req.user = { userId, nickname: 'Anna' }; next(); });
  app.use('/api/game', gameRouter);
  app.use('/api/leaderboard', leaderboardRouter);
});
beforeEach(async () => {
  db = createLocalClient(null);
  getDB.mockReturnValue(db);
  const { data } = await db.from('users').insert({ nickname: 'Anna', password_hash: 'x' }).select('id').single();
  userId = data.id;
});
const post = body => request(app).post('/api/game/profile-style').send(body);

describe('profile style', () => {
  it('starts from the defaults and lists locked options', async () => {
    const res = await request(app).get('/api/game/profile');
    expect(res.body.data.style).toEqual({ title: 'recluta', frame: 'argento', emblem: 'moon' });
    const gold = res.body.data.style_options.frame.find(f => f.id === 'oro');
    expect(gold.locked).toBe(true);
    expect(gold.hint).toMatch(/wave 20/);
  });

  it('saves free choices and refuses locked or unknown ones', async () => {
    expect((await post({ frame: 'giada', emblem: 'star', title: 'pilota' })).body.success).toBe(true);
    expect((await post({ frame: 'oro' })).body.error).toMatch(/sbloccato/);
    expect((await post({ emblem: '<img>' })).body.error).toMatch(/non valida/);
    const { data } = await db.from('users').select('profile_style').eq('id', userId).single();
    expect(data.profile_style).toEqual({ title: 'pilota', frame: 'giada', emblem: 'star' });
  });

  it('unlocks with progress and badges', async () => {
    await db.from('users').update({ max_wave: 31, badges: ['raid_top'] }).eq('id', userId);
    expect((await post({ frame: 'oro', emblem: 'crown', title: 'veterano' })).body.success).toBe(true);
    expect((await post({ title: 'raider', frame: 'cristallo', emblem: 'skull' })).body.success).toBe(true);
    expect((await post({ title: 'mvp' })).body.success).toBe(false);
  });

  it('shows on the leaderboard', async () => {
    await db.from('users').update({ profile_style: { title: 'pilota', frame: 'viola', emblem: 'bolt' } }).eq('id', userId);
    await db.from('scores').insert({ user_id: userId, nickname: 'Anna', score: 1000, wave: 3 });
    const res = await request(app).get('/api/leaderboard/scores');
    const row = res.body.data.find(r => r.nickname === 'Anna');
    expect(row.style).toEqual({ title: 'PILOTA DI SELENE', frame: 'viola', emblem: 'bolt' });
  });
});
