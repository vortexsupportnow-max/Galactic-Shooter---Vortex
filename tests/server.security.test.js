'use strict';

jest.mock('../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';
process.env.SUPABASE_URL = 'http://localhost';
process.env.SUPABASE_ANON_KEY = 'test-key';

const request = require('supertest');
const { getDB } = require('../db/database');
const app = require('../server');

describe('GET /api/health', () => {
  it('reports status without leaking secrets', async () => {
    getDB.mockReturnValue({
      from: () => ({ select: () => ({ limit: async () => ({ data: [], error: null }) }) })
    });

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.data.database.reachable).toBe(true);
    expect(res.body.data.database.key).toBe('anon');
    expect(res.body.data.env).toBe('test');
    // No key material anywhere in the payload
    expect(JSON.stringify(res.body)).not.toMatch(/test-key|test-secret/);
  });

  it('stays up and reports the outage when the database is unreachable', async () => {
    getDB.mockReturnValue({
      from: () => ({ select: () => ({ limit: async () => { throw new Error('connection refused'); } }) })
    });

    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.body.data.database.status).toBe('unreachable');
    expect(res.body.data.database.reachable).toBe(false);
    expect(JSON.stringify(res.body)).not.toContain('connection refused');
  });

  // The exact failure you get from running db/schema.sql (which locks the database) while the server
  // still authenticates with the anon key.
  it('distinguishes a permissions refusal from an outage', async () => {
    getDB.mockReturnValue({
      from: () => ({
        select: () => ({
          limit: async () => ({ data: null, error: { message: 'permission denied for table users', code: '42501' } })
        })
      })
    });

    const res = await request(app).get('/api/health');

    expect(res.body.data.database.status).toBe('denied');
    expect(res.body.data.database.hint).toMatch(/SUPABASE_SERVICE_ROLE_KEY/);
  });
});

describe('security headers', () => {
  it('sends a strict CSP and the usual hardening headers', async () => {
    const res = await request(app).get('/api/leaderboard/nope');

    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['content-security-policy']).toContain("script-src 'self'");
    expect(res.headers['content-security-policy']).toContain("frame-ancestors 'none'");
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-frame-options']).toBe('DENY');
    expect(res.headers['referrer-policy']).toBe('no-referrer');
  });

  it('does not advertise the framework', async () => {
    const res = await request(app).get('/');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('lets the CDN cache static files and pages, but never the service worker', async () => {
    const font = await request(app).get('/fonts/press-start-2p-latin.woff2');
    expect(font.headers['cache-control']).toMatch(/s-maxage=86400/);
    for (const page of ['/', '/privacy', '/termini', '/en/privacy', '/en/terms', '/en/delete-account', '/some/spa/route']) {
      const res = await request(app).get(page);
      expect(res.headers['cache-control']).toMatch(/max-age=0, s-maxage=300/);
    }
    const sw = await request(app).get('/sw.js');
    expect(sw.headers['cache-control']).toBe('no-cache');
  });

  it('keeps API responses out of shared caches', async () => {
    const res = await request(app).get('/api/leaderboard/nope');
    expect(res.headers['cache-control']).toBe('no-store');
  });
});

describe('API surface', () => {
  it('404s unknown API paths instead of serving the SPA shell', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ success: false, error: 'Non trovato' });
  });

  it('requires a token on game routes', async () => {
    const res = await request(app).get('/api/game/profile');
    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  it('rejects a forged token', async () => {
    const res = await request(app)
      .get('/api/game/profile')
      .set('Authorization', 'Bearer not.a.real.token');
    expect(res.status).toBe(401);
  });

  it('answers malformed JSON in the API response shape', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"nickname": broken');
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ success: false, error: 'Richiesta non valida' });
  });

  it('rejects bodies larger than the 16kb cap', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ nickname: 'a'.repeat(20000), password: 'x'.repeat(20000) });
    expect(res.status).toBe(400);
  });
});
