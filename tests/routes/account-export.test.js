'use strict';

// Runs the export route against the real in-memory local database, so the
// queries themselves are exercised, not just mocked call chains.
const { createLocalClient } = require('../../db/localDb');

let mockDb;
jest.mock('../../db/database', () => ({
  getDB: () => mockDb,
  initDB: jest.fn().mockResolvedValue(undefined)
}));

const request = require('supertest');
const express = require('express');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../../config');
const authRouter = require('../../routes/auth');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  return app;
}

async function seedPlayer(nickname) {
  const { data: user } = await mockDb.from('users')
    .insert({ nickname, password_hash: 'secret-hash', recovery_hash: 'secret-recovery', coins: 42 })
    .select('id').single();
  await mockDb.from('scores').insert({ user_id: user.id, nickname, score: 1234, wave: 7 });
  await mockDb.from('user_skins').insert({ user_id: user.id, skin_id: 'nebula' });
  return user.id;
}

beforeEach(() => { mockDb = createLocalClient(null); });

test('returns the player\'s own data without credential hashes', async () => {
  const id = await seedPlayer('Pilot1');
  const other = await seedPlayer('Pilot2');
  const token = jwt.sign({ userId: id, nickname: 'Pilot1' }, JWT_SECRET);

  const res = await request(buildApp())
    .get('/api/auth/account/export')
    .set('Authorization', `Bearer ${token}`);

  expect(res.status).toBe(200);
  expect(res.headers['content-disposition']).toMatch(/attachment/);
  const data = res.body.data;
  expect(data.account).toMatchObject({ id, nickname: 'Pilot1', coins: 42 });
  expect(data.account).not.toHaveProperty('password_hash');
  expect(data.account).not.toHaveProperty('recovery_hash');
  expect(data.scores).toHaveLength(1);
  expect(data.scores[0]).toMatchObject({ user_id: id, score: 1234 });
  expect(data.user_skins.map(s => s.skin_id)).toEqual(['nebula']);
  // nothing from the other player leaks in
  expect(JSON.stringify(data)).not.toContain('Pilot2');
  expect(data.scores.every(s => s.user_id === id)).toBe(true);
  expect(other).not.toBe(id);
  expect(typeof data.exportedAt).toBe('string');
});

test('requires a valid session', async () => {
  const res = await request(buildApp()).get('/api/auth/account/export');
  expect(res.status).toBe(401);
});

test('a token for a deleted account cannot export anything', async () => {
  const id = await seedPlayer('Gone1');
  const token = jwt.sign({ userId: id, nickname: 'Gone1' }, JWT_SECRET);
  await mockDb.from('users').delete().eq('id', id);

  const res = await request(buildApp())
    .get('/api/auth/account/export')
    .set('Authorization', `Bearer ${token}`);
  expect(res.status).toBe(401);
});
