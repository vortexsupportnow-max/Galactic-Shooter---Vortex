'use strict';

// Admin rename: the old nickname keeps working as a login, the player is told once.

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
// One admin session for the whole file (the session route allows 5 per 15 min);
// the token is stateless, so it survives the fresh DB of each test.
let cachedAdmin = null;
async function adminToken() {
  if (cachedAdmin) return cachedAdmin;
  const res = await request(app).post('/api/admin/session').set(as('Sam')).send({ password: 'passwordSam1' });
  cachedAdmin = res.body.data.token;
  return cachedAdmin;
}

describe('a renamed player keeps the old nickname as a login', () => {
  const login = nickname => request(app).post('/api/auth/login').send({ nickname, password: 'passwordSam1' });
  const rename = (t, nickname) => request(app).post('/api/admin/rename').set(as('Sam', t)).send({ userId: users.Cheater.id, nickname });

  it('signs in with the old name and is told the new one once', async () => {
    const t = await adminToken();
    expect((await rename(t, 'Pilota 77')).body.success).toBe(true);
    const first = await login('cheater');
    expect(first.body.success).toBe(true);
    expect(first.body.data.nickname).toBe('Pilota 77');
    expect(first.body.data.renamedTo).toBe('Pilota 77');
    const again = await login('Cheater');
    expect(again.body.success).toBe(true);
    expect(again.body.data.renamedTo).toBeFalsy();
    expect((await login('Pilota 77')).body.success).toBe(true);
  });

  it('a player already signed in sees the notice through /auth/me', async () => {
    const t = await adminToken();
    await rename(t, 'Pilota 77');
    const me = await request(app).get('/api/auth/me').set(as('Cheater'));
    expect(me.body.data.nickname).toBe('Pilota 77');
    expect(me.body.data.renamedTo).toBe('Pilota 77');
    expect(me.body.data.rename_pending).toBeUndefined();
    expect((await request(app).get('/api/auth/me').set(as('Cheater'))).body.data.renamedTo).toBeFalsy();
    // the notice is gone for the login too
    expect((await login('Cheater')).body.data.renamedTo).toBeFalsy();
  });

  it('keeps the original name across a second rename, and frees it on a rename back', async () => {
    const t = await adminToken();
    await rename(t, 'Pilota 77');
    await rename(t, 'Pilota 88');
    expect((await login('Pilota 77')).body.success).toBe(false);
    expect((await rename(t, 'Pilota 88')).body.error).toMatch(/già il suo/);
    expect((await rename(t, 'cheater')).body.success).toBe(true);
    const { data } = await db.from('users').select('nickname, old_nickname, rename_pending').eq('id', users.Cheater.id).single();
    expect(data).toEqual({ nickname: 'cheater', old_nickname: null, rename_pending: false });
  });

  it('once the player has seen the notice, the next rename keeps the current name instead', async () => {
    const t = await adminToken();
    await rename(t, 'Pilota 77');
    expect((await login('Cheater')).body.data.renamedTo).toBe('Pilota 77');
    await rename(t, 'Pilota 88');
    expect((await login('Cheater')).body.success).toBe(false);
    const viaLast = await login('pilota 77');
    expect(viaLast.body.data).toMatchObject({ nickname: 'Pilota 88', renamedTo: 'Pilota 88' });
  });

  it('nobody else can take the old name', async () => {
    const t = await adminToken();
    await rename(t, 'Pilota 77');
    const reg = await request(app).post('/api/auth/register').send({ nickname: 'Cheater', password: 'passwordNew1', acceptTerms: true });
    expect(reg.body.success).toBe(false);
    expect(reg.body.error).toMatch(/uso/);
    expect((await request(app).post('/api/admin/rename').set(as('Sam', t)).send({ userId: users.Nice.id, nickname: 'CHEATER' })).body.error).toMatch(/uso/);
  });
});
