'use strict';

// Owner-only admin panel.

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const bcrypt = require('bcryptjs');
const { getDB } = require('../../db/database');
const { createLocalClient } = require('../../db/localDb');
const authMiddleware = require('../../middleware/auth');
const { signSession } = require('../../lib/session');
const adminRouter = require('../../routes/admin');
const authRouter = require('../../routes/auth');

let db, app;
const users = {};
const tokens = {};

beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  app.use('/api/admin', authMiddleware, adminRouter);
});
beforeEach(async () => {
  db = createLocalClient(null);
  getDB.mockReturnValue(db);
  const hash = await bcrypt.hash('passwordSam1', 4);
  for (const nick of ['Sam', 'Cheater', 'Nice']) {
    const { data } = await db.from('users').insert({ nickname: nick, password_hash: hash }).select('id, nickname, token_version').single();
    users[nick] = data;
    tokens[nick] = signSession(data);
  }
  process.env.ADMIN_USER_ID = String(users.Sam.id);
});
afterAll(() => { delete process.env.ADMIN_USER_ID; });

const as = (nick, admin) => {
  const h = { Authorization: `Bearer ${tokens[nick]}` };
  if (admin) h['X-Admin-Token'] = admin;
  return h;
};
async function adminToken() {
  const res = await request(app).post('/api/admin/session').set(as('Sam')).send({ password: 'passwordSam1' });
  return res.body.data.token;
}

describe('admin panel', () => {
  it('is a 404 for everyone but ADMIN_USER_ID, and for nobody when unset', async () => {
    expect((await request(app).post('/api/admin/session').set(as('Cheater')).send({ password: 'passwordSam1' })).status).toBe(404);
    delete process.env.ADMIN_USER_ID;
    expect((await request(app).post('/api/admin/session').set(as('Sam')).send({ password: 'passwordSam1' })).status).toBe(404);
  });

  it('needs the password again, and the admin token for every action', async () => {
    expect((await request(app).post('/api/admin/session').set(as('Sam')).send({ password: 'wrong-pass' })).body.error).toMatch(/errata/);
    expect((await request(app).get('/api/admin/stats').set(as('Sam'))).body.adminExpired).toBe(true);
    const t = await adminToken();
    const stats = await request(app).get('/api/admin/stats').set(as('Sam', t));
    expect(stats.body.data.players).toBe(3);
    // another user's session with a stolen admin token is still refused
    expect((await request(app).get('/api/admin/stats').set(as('Cheater', t))).status).toBe(404);
  });

  it('the admin token dies with "sign out everywhere"', async () => {
    const t = await adminToken();
    await db.from('users').update({ token_version: 5 }).eq('id', users.Sam.id);
    tokens.Sam = signSession({ ...users.Sam, token_version: 5 });
    expect((await request(app).get('/api/admin/stats').set(as('Sam', t))).body.adminExpired).toBe(true);
  });

  it('finds, renames and suspends a player, and logs it', async () => {
    const t = await adminToken();
    const found = await request(app).get('/api/admin/find?q=chea').set(as('Sam', t));
    expect(found.body.data.map(u => u.nickname)).toEqual(['Cheater']);

    await db.from('scores').insert({ user_id: users.Cheater.id, nickname: 'Cheater', score: 999999, wave: 50 });
    const r1 = await request(app).post('/api/admin/rename').set(as('Sam', t)).send({ userId: users.Cheater.id, nickname: 'Pilota 77' });
    expect(r1.body.success).toBe(true);
    expect((await db.from('scores').select('nickname').eq('user_id', users.Cheater.id).single()).data.nickname).toBe('Pilota 77');
    expect((await request(app).post('/api/admin/rename').set(as('Sam', t)).send({ userId: users.Cheater.id, nickname: 'Nice' })).body.error).toMatch(/uso/);

    const ban = await request(app).post('/api/admin/ban').set(as('Sam', t)).send({ userId: users.Cheater.id, banned: true, reason: 'punteggio impossibile' });
    expect(ban.body.data.removed.scores).toBe(1);
    // signed out and can't log in
    expect((await request(app).get('/api/admin/stats').set(as('Cheater'))).status).toBe(401);
    const login = await request(app).post('/api/auth/login').send({ nickname: 'Pilota 77', password: 'passwordSam1' });
    expect(login.body.error).toMatch(/sospeso/);
    // lifted
    await request(app).post('/api/admin/ban').set(as('Sam', t)).send({ userId: users.Cheater.id, banned: false });
    expect((await request(app).post('/api/auth/login').send({ nickname: 'Pilota 77', password: 'passwordSam1' })).body.success).toBe(true);

    const { data: log } = await db.from('admin_log').select('action');
    expect(log.map(l => l.action)).toEqual(['session', 'rename', 'ban', 'unban']);
  });

  it('cannot suspend itself and has no way to give currency', async () => {
    const t = await adminToken();
    expect((await request(app).post('/api/admin/ban').set(as('Sam', t)).send({ userId: users.Sam.id, banned: true })).body.success).toBe(false);
    expect((await request(app).post('/api/admin/grant').set(as('Sam', t)).send({ userId: users.Nice.id, coins: 1e9 })).status).toBe(404);
  });

  it('marks the owner account as admin in /auth/me', async () => {
    expect((await request(app).get('/api/auth/me').set(as('Sam'))).body.data.admin).toBe(true);
    expect((await request(app).get('/api/auth/me').set(as('Nice'))).body.data.admin).toBeUndefined();
  });
});
