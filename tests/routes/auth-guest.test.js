'use strict';

// Guest accounts: GIOCA SUBITO creates a real account row with a random
// "Ospite-" nickname; SALVA I PROGRESSI turns the same row into a normal
// account. Guests stay off the public leaderboards and the ranked daily.

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const jwt = require('jsonwebtoken');
const { getDB } = require('../../db/database');
const { createLocalClient } = require('../../db/localDb');
const authMiddleware = require('../../middleware/auth');
const authRouter = require('../../routes/auth');
const gameRouter = require('../../routes/game');
const leaderboardRouter = require('../../routes/leaderboard');
const { purgeInactiveUsers, GUEST_INACTIVE_DAYS } = require('../../lib/inactivity');

let db, app;
beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  app.use('/api/game', authMiddleware, gameRouter);
  app.use('/api/leaderboard', leaderboardRouter);
});
beforeEach(() => { db = createLocalClient(null); getDB.mockReturnValue(db); });

const guest = () => request(app).post('/api/auth/guest').send({ acceptTerms: true });
const withToken = (req, token) => req.set('Authorization', `Bearer ${token}`);

async function playRun(token, score, wave = 3) {
  const start = await withToken(request(app).post('/api/game/start-run').send({}), token);
  const users = (await db.from('users').select('id, run_started_at')).data;
  // let the run look long enough for the waves claimed
  for (const u of users) if (u.run_started_at) await db.from('users').update({ run_started_at: new Date(Date.now() - 10 * 60000).toISOString() }).eq('id', u.id);
  return withToken(request(app).post('/api/game/save-score').send({ runId: start.body.data.runId, score, wave, enemiesKilled: 20 }), token);
}

describe('guest accounts', () => {
  it('needs the terms accepted', async () => {
    const res = await request(app).post('/api/auth/guest').send({});
    expect(res.body.success).toBe(false);
  });

  it('creates a playable account with a long-lived token', async () => {
    const res = await guest();
    expect(res.body.success).toBe(true);
    expect(res.body.data.nickname).toMatch(/^Ospite-\d{5}$/);
    const decoded = jwt.decode(res.body.data.token);
    expect(decoded.exp - decoded.iat).toBeGreaterThan(300 * 86400);
    const me = await withToken(request(app).get('/api/auth/me'), res.body.data.token);
    expect(me.body.data.guest).toBe(true);
    expect(me.body.data.token).toBeTruthy();
    const profile = await withToken(request(app).get('/api/game/profile'), res.body.data.token);
    expect(profile.body.success).toBe(true);
  });

  it('keeps guests off the leaderboard until they save their progress', async () => {
    const g = (await guest()).body.data;
    expect((await playRun(g.token, 5000)).body.success).toBe(true);
    let board = await request(app).get('/api/leaderboard/scores');
    expect(board.body.data).toEqual([]);

    const claim = await withToken(request(app).post('/api/auth/claim-guest')
      .send({ nickname: 'Nuovo', password: 'password1', acceptTerms: true }), g.token);
    expect(claim.body.success).toBe(true);
    expect(claim.body.data.recoveryCode).toBeTruthy();

    // same row: the run is still there, under the new name
    board = await request(app).get('/api/leaderboard/scores');
    expect(board.body.data.map(r => [r.nickname, r.score])).toEqual([['Nuovo', 5000]]);
    const u = (await db.from('users').select('*').eq('nickname', 'Nuovo').single()).data;
    expect(u.is_guest).toBe(false);
    expect(u.games_played).toBe(1);

    // the old guest token is dead, the new one works, and the password logs in
    expect((await withToken(request(app).get('/api/game/profile'), g.token)).status).toBe(401);
    expect((await withToken(request(app).get('/api/game/profile'), claim.body.data.token)).body.success).toBe(true);
    const login = await request(app).post('/api/auth/login').send({ nickname: 'Nuovo', password: 'password1' });
    expect(login.body.success).toBe(true);
  });

  it('checks the new nickname like a registration', async () => {
    await db.from('users').insert({ nickname: 'Preso', password_hash: 'x' });
    const g = (await guest()).body.data;
    const claim = body => withToken(request(app).post('/api/auth/claim-guest').send({ password: 'password1', acceptTerms: true, ...body }), g.token);
    expect((await claim({ nickname: 'preso' })).body.error).toBe('Nickname già in uso');
    expect((await claim({ nickname: 'Ospite-123' })).body.success).toBe(false);
    expect((await claim({ nickname: 'ab' })).body.success).toBe(false);
    expect((await claim({ nickname: 'Valido', acceptTerms: false })).body.success).toBe(false);
    const reg = await request(app).post('/api/auth/register').send({ nickname: 'ospite 42', password: 'password1', acceptTerms: true });
    expect(reg.body.success).toBe(false);
  });

  it('a registered account cannot be claimed again', async () => {
    const reg = await request(app).post('/api/auth/register').send({ nickname: 'Reale', password: 'password1', acceptTerms: true });
    const claim = await withToken(request(app).post('/api/auth/claim-guest')
      .send({ nickname: 'Altro', password: 'password1', acceptTerms: true }), reg.body.data.token);
    expect(claim.body.success).toBe(false);
  });

  it('guests play the daily challenge only as practice', async () => {
    const g = (await guest()).body.data;
    const start = await withToken(request(app).post('/api/game/daily/start').send({}), g.token);
    expect(start.body.data).toMatchObject({ ranked: false, guest: true });
  });

  it('a guest can delete the account without a password', async () => {
    const g = (await guest()).body.data;
    const del = await withToken(request(app).delete('/api/auth/guest').send({ confirmation: 'ELIMINA' }), g.token);
    expect(del.body.success).toBe(true);
    expect((await db.from('users').select('id')).data).toEqual([]);
  });

  it('unused guests are deleted after 30 days, registered accounts are kept', async () => {
    const day = 86400000;
    const old = new Date(Date.now() - (GUEST_INACTIVE_DAYS + 1) * day).toISOString();
    await db.from('users').insert({ nickname: 'Ospite-11111', password_hash: 'x', is_guest: true, last_seen_at: old });
    await db.from('users').insert({ nickname: 'Ospite-22222', password_hash: 'x', is_guest: true });
    await db.from('users').insert({ nickname: 'Fedele', password_hash: 'x', last_seen_at: old });
    expect(await purgeInactiveUsers(db, { force: true })).toBe(1);
    const left = (await db.from('users').select('nickname')).data.map(u => u.nickname).sort();
    expect(left).toEqual(['Fedele', 'Ospite-22222']);
  });
});
