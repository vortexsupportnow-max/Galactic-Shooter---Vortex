'use strict';

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';
process.env.SUPABASE_URL = 'http://localhost';
process.env.SUPABASE_ANON_KEY = 'test-key';

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
// Run sessions have their own tests (tests/runSession.test.js); here every run is accepted
jest.mock('../../lib/runSession', () => ({
  startRun: jest.fn().mockResolvedValue('0'.repeat(32)),
  consumeRun: jest.fn().mockResolvedValue({ ok: true })
}));
const gameRouter = require('../../routes/game');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    req.user = { userId: 'test-user-id', nickname: 'Tester' };
    next();
  });
  app.use('/api/game', gameRouter);
  return app;
}

// A DB that fails loudly: validation must reject before any query runs.
function poisonedDB() {
  return {
    from: jest.fn(() => { throw new Error('DB should not be touched for a rejected run'); }),
    rpc: jest.fn(() => { throw new Error('DB should not be touched for a rejected run'); })
  };
}

describe('POST /api/game/save-score — run validation', () => {
  let app;
  beforeAll(() => { app = buildApp(); });
  beforeEach(() => { getDB.mockReturnValue(poisonedDB()); });

  const rejected = [
    ['a score no run could reach',   { score: 999999999, wave: 3, enemiesKilled: 10 }],
    ['more kills than waves allow',  { score: 1000, wave: 1, enemiesKilled: 5000 }],
    ['gems out of thin air',         { score: 1000, wave: 5, enemiesKilled: 10, gemsCollected: 9000 }],
    ['a wave beyond the cap',        { score: 1000, wave: 999999, enemiesKilled: 0 }],
    ['a negative score',             { score: -50, wave: 2, enemiesKilled: 0 }],
    ['wave zero',                    { score: 100, wave: 0, enemiesKilled: 0 }],
    ['non-numeric values',           { score: 'NaN', wave: 'lots', enemiesKilled: 0 }],
    ['an empty body',                {}]
  ];

  rejected.forEach(([desc, body]) => {
    it(`rejects ${desc}`, async () => {
      const res = await request(app).post('/api/game/save-score').send(body);
      expect(res.body.success).toBe(false);
      expect(getDB().from).not.toHaveBeenCalled();
    });
  });

  it('accepts a plausible run', async () => {
    const userData = { nickname: 'Tester', max_score: 0, max_wave: 0, games_played: 0, coins: 0, gems: 0 };
    getDB.mockReturnValue({
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        insert: jest.fn().mockReturnThis(),
        update: jest.fn().mockReturnThis(),
        single: jest.fn().mockResolvedValue({ data: userData, error: null })
      }),
      rpc: jest.fn().mockResolvedValue({ data: null, error: null })
    });

    const res = await request(app)
      .post('/api/game/save-score')
      .send({ score: 12000, wave: 8, enemiesKilled: 120, gemsCollected: 6 });

    expect(res.body.success).toBe(true);
  });
});

describe('POST /api/game/upgrade-ability — ability id validation', () => {
  let app;
  beforeAll(() => { app = buildApp(); });

  it('rejects an ability id that does not exist', async () => {
    getDB.mockReturnValue(poisonedDB());
    const res = await request(app).post('/api/game/upgrade-ability').send({ abilityId: 'not_a_real_ability' });
    expect(res.body).toEqual({ success: false, error: 'Abilità sconosciuta' });
  });

  it('rejects a non-string ability id', async () => {
    getDB.mockReturnValue(poisonedDB());
    const res = await request(app).post('/api/game/upgrade-ability').send({ abilityId: { toString: 'shield' } });
    expect(res.body).toEqual({ success: false, error: 'Abilità sconosciuta' });
  });
});
