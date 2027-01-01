'use strict';

// CAMBIO VALUTE: gems go out, coins / tokens / Fionda shots come in, at the
// server's prices only.

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
const { createLocalClient } = require('../../db/localDb');
const { EXCHANGE_OFFERS } = require('../../lib/exchange');
const gameRouter = require('../../routes/game');

let db, userId, app;

beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use('/api/game', (req, res, next) => { req.user = { userId }; next(); }, gameRouter);
});
beforeEach(async () => {
  db = createLocalClient(null);
  getDB.mockReturnValue(db);
  const { data } = await db.from('users').insert({ nickname: 'Tester', password_hash: 'x', gems: 200, coins: 40 })
    .select('id').single();
  userId = data.id;
});

const swap = body => request(app).post('/api/game/exchange').send(body);
const me = async () => (await db.from('users').select('*').eq('id', userId).single()).data;

describe('currency exchange', () => {
  it('lists the offers without their database columns', async () => {
    const res = await request(app).get('/api/game/exchange');
    expect(res.body.data.offers.map(o => o.id)).toEqual(EXCHANGE_OFFERS.map(o => o.id));
    expect(res.body.data.offers.every(o => o.gems > 0 && o.amount > 0 && !('column' in o))).toBe(true);
  });

  it.each(EXCHANGE_OFFERS.map(o => [o.id, o]))('%s takes the gems and gives exactly its amount', async (id, o) => {
    const before = await me();
    const res = await swap({ offerId: id });
    expect(res.body.success).toBe(true);
    const u = await me();
    expect(u.gems).toBe(200 - o.gems);
    for (const c of ['coins', 'upgrade_tokens', 'bonus_wheel_spins']) {
      expect(Number(u[c] || 0)).toBe(Number(before[c] || 0) + (c === o.column ? o.amount : 0));
    }
    expect(res.body.data.balance.gems).toBe(u.gems);
  });

  it('refuses without enough gems and changes nothing', async () => {
    await db.from('users').update({ gems: 9 }).eq('id', userId);
    const res = await swap({ offerId: 'coins_s' });
    expect(res.body).toMatchObject({ success: false, error: 'Gemme insufficienti (servono 10)' });
    expect(await me()).toMatchObject({ gems: 9, coins: 40 });
  });

  it('ignores prices, amounts and offers made up by the client', async () => {
    expect((await swap({ offerId: 'coins_s', gems: 0, amount: 999999, column: 'gems' })).body.success).toBe(true);
    expect(await me()).toMatchObject({ gems: 190, coins: 540 });
    for (const offerId of ['gems', '__proto__', null, { id: 'coins_s' }, undefined]) {
      expect((await swap({ offerId })).body).toMatchObject({ success: false, error: 'Cambio non valido' });
    }
    expect((await me()).gems).toBe(190);
  });

  it('two taps at once pay twice or once, never for free', async () => {
    await db.from('users').update({ gems: 15 }).eq('id', userId);
    const [a, b] = await Promise.all([swap({ offerId: 'coins_s' }), swap({ offerId: 'coins_s' })]);
    expect([a, b].filter(r => r.body.success)).toHaveLength(1);
    expect(await me()).toMatchObject({ gems: 5, coins: 540 });
  });
});
