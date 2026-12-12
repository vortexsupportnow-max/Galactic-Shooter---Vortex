'use strict';

// Account security flows end to end (real routes, real middleware, in-memory DB).
const { createLocalClient } = require('../../db/localDb');

let mockDb;
jest.mock('../../db/database', () => ({
  getDB: () => mockDb,
  initDB: jest.fn().mockResolvedValue(undefined)
}));

const request = require('supertest');
const express = require('express');
const { TERMS_VERSION } = require('../../lib/session');

// Fresh router per test: the per-IP rate limiter (30 requests / 15 min) lives in
// the module and would otherwise carry over between tests.
function buildApp() {
  let authRouter, authMiddleware;
  jest.isolateModules(() => {
    authRouter = require('../../routes/auth');
    authMiddleware = require('../../middleware/auth');
  });
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  // any protected route will do to check whether a token still works
  app.get('/api/protected', authMiddleware, (req, res) => res.json({ success: true }));
  return app;
}

const PASSWORD = 'Original-pass1';
let app;

async function register(nickname = 'Secure1') {
  const res = await request(app).post('/api/auth/register').send({ nickname, password: PASSWORD, acceptTerms: true });
  expect(res.body.success).toBe(true);
  return res.body.data;
}
const login = (nickname, password) => request(app).post('/api/auth/login').send({ nickname, password });
const canUse = async token =>
  (await request(app).get('/api/protected').set('Authorization', `Bearer ${token}`)).status === 200;
const userRow = async nickname =>
  (await mockDb.from('users').select('*').eq('nickname', nickname).single()).data;

beforeEach(() => {
  mockDb = createLocalClient(null);
  app = buildApp();
});

describe('login lockout', () => {
  test('locks the account after 10 wrong passwords, even for the right one', async () => {
    await register();
    for (let i = 0; i < 10; i++) {
      expect((await login('Secure1', 'wrong-pass-' + i)).body.error).toBe('Nickname o password non validi');
    }
    const locked = await login('Secure1', PASSWORD);
    expect(locked.body.success).toBe(false);
    expect(locked.body.error).toMatch(/bloccato/);
  });

  test('a successful login resets the counter', async () => {
    await register();
    for (let i = 0; i < 9; i++) await login('Secure1', 'wrong-pass-' + i);
    expect((await login('Secure1', PASSWORD)).body.success).toBe(true);
    expect((await userRow('Secure1')).failed_logins).toBe(0);
    expect((await login('Secure1', 'wrong-again')).body.error).toBe('Nickname o password non validi');
  });

  test('the lock expires', async () => {
    await register();
    await mockDb.from('users').update({ locked_until: new Date(Date.now() - 1000).toISOString() }).eq('nickname', 'Secure1');
    expect((await login('Secure1', PASSWORD)).body.success).toBe(true);
  });

  test('the recovery code lifts the lock', async () => {
    const { recoveryCode } = await register();
    await mockDb.from('users').update({ locked_until: new Date(Date.now() + 600e3).toISOString() }).eq('nickname', 'Secure1');
    const rec = await request(app).post('/api/auth/recover')
      .send({ nickname: 'Secure1', code: recoveryCode, newPassword: 'Brand-new-pass2' });
    expect(rec.body.success).toBe(true);
    expect((await login('Secure1', 'Brand-new-pass2')).body.success).toBe(true);
  });
});

describe('change password', () => {
  test('needs the current password, then signs out other sessions', async () => {
    const { token } = await register();
    const otherDevice = (await login('Secure1', PASSWORD)).body.data.token;

    const wrong = await request(app).post('/api/auth/change-password').set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'not-it-at-all', newPassword: 'Second-pass22' });
    expect(wrong.body).toEqual({ success: false, error: 'Password attuale non corretta' });

    const ok = await request(app).post('/api/auth/change-password').set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASSWORD, newPassword: 'Second-pass22' });
    expect(ok.body.success).toBe(true);

    expect(await canUse(ok.body.data.token)).toBe(true);   // this device continues
    expect(await canUse(token)).toBe(false);               // its old token is gone
    expect(await canUse(otherDevice)).toBe(false);         // so is every other session
    expect((await login('Secure1', PASSWORD)).body.success).toBe(false);
    expect((await login('Secure1', 'Second-pass22')).body.success).toBe(true);
  });

  test('validates the new password', async () => {
    const { token } = await register();
    const short = await request(app).post('/api/auth/change-password').set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASSWORD, newPassword: 'short' });
    expect(short.body.success).toBe(false);
    const same = await request(app).post('/api/auth/change-password').set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASSWORD, newPassword: PASSWORD });
    expect(same.body.success).toBe(false);
  });
});

test('logout-all invalidates every token but keeps this device signed in', async () => {
  const { token } = await register();
  const otherDevice = (await login('Secure1', PASSWORD)).body.data.token;
  const res = await request(app).post('/api/auth/logout-all').set('Authorization', `Bearer ${token}`);
  expect(res.body.success).toBe(true);
  expect(await canUse(token)).toBe(false);
  expect(await canUse(otherDevice)).toBe(false);
  expect(await canUse(res.body.data.token)).toBe(true);
});

test('tokens issued before token versions existed keep working (version 0)', async () => {
  const jwt = require('jsonwebtoken');
  const { JWT_SECRET } = require('../../config');
  await register();
  const { id } = await userRow('Secure1');
  const legacy = jwt.sign({ userId: id, nickname: 'Secure1' }, JWT_SECRET, { expiresIn: '7d' });
  expect(await canUse(legacy)).toBe(true);
});

describe('terms acceptance', () => {
  test('registration records the current version', async () => {
    const { token } = await register();
    const row = await userRow('Secure1');
    expect(row.terms_version).toBe(TERMS_VERSION);
    expect(typeof row.terms_accepted_at).toBe('string');
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.body.data.termsOutdated).toBe(false);
    expect(me.body.data).not.toHaveProperty('terms_version');
    expect(me.body.data).not.toHaveProperty('token_version');
  });

  test('an older account is asked once, then recorded', async () => {
    const { token } = await register();
    await mockDb.from('users').update({ terms_version: null, terms_accepted_at: null }).eq('nickname', 'Secure1');
    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(me.body.data.termsOutdated).toBe(true);

    const bad = await request(app).post('/api/auth/accept-terms').set('Authorization', `Bearer ${token}`).send({ version: 'old' });
    expect(bad.body.success).toBe(false);
    const ok = await request(app).post('/api/auth/accept-terms').set('Authorization', `Bearer ${token}`).send({ version: TERMS_VERSION });
    expect(ok.body.success).toBe(true);
    expect((await userRow('Secure1')).terms_version).toBe(TERMS_VERSION);
  });
});
