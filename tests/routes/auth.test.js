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
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { getDB } = require('../../db/database');
const authRouter = require('../../routes/auth');
const { GENERIC_ERROR } = require('../../lib/respond');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  return app;
}

// Helper: build a chainable Supabase query mock
function mockQuery(result) {
  const q = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    insert: jest.fn().mockReturnThis(),
    single: jest.fn().mockResolvedValue(result),
    maybeSingle: jest.fn().mockResolvedValue(result),
    limit: jest.fn().mockReturnThis(),
  };
  return q;
}

describe('POST /api/auth/register', () => {
  let app;
  beforeAll(() => { app = buildApp(); });

  it('returns error when nickname is missing', async () => {
    const res = await request(app).post('/api/auth/register').send({ password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Nickname e password richiesti' });
  });

  it('returns error when password is missing', async () => {
    const res = await request(app).post('/api/auth/register').send({ nickname: 'Alice' });
    expect(res.body).toEqual({ success: false, error: 'Nickname e password richiesti' });
  });

  it('returns error when nickname is too short (< 3 chars)', async () => {
    const res = await request(app).post('/api/auth/register').send({ nickname: 'AB', password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Il nickname deve avere da 3 a 20 caratteri' });
  });

  it('returns error when nickname is too long (> 20 chars)', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ nickname: 'A'.repeat(21), password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Il nickname deve avere da 3 a 20 caratteri' });
  });

  it('returns error when password is too short (< 8 chars)', async () => {
    const res = await request(app).post('/api/auth/register').send({ nickname: 'Alice', password: 'short' });
    expect(res.body).toEqual({ success: false, error: 'La password deve avere almeno 8 caratteri' });
  });

  it('returns error when nickname contains profanity', async () => {
    const res = await request(app).post('/api/auth/register').send({ nickname: 'CazzoXX', password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Il nickname contiene parole non consentite' });
  });

  it('returns error when nickname contains English profanity', async () => {
    const res = await request(app).post('/api/auth/register').send({ nickname: 'FuckYou', password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Il nickname contiene parole non consentite' });
  });

  it('returns error when nickname uses leet-speak to bypass filter', async () => {
    const res = await request(app).post('/api/auth/register').send({ nickname: 'c4zz0', password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Il nickname contiene parole non consentite' });
  });

  it('requires the age/terms checkbox before touching the database', async () => {
    const supabase = { from: jest.fn() };
    getDB.mockReturnValue(supabase);
    for (const acceptTerms of [undefined, false, 'true', 1]) {
      const res = await request(app).post('/api/auth/register')
        .send({ nickname: 'Alice', password: 'secret123', acceptTerms });
      expect(res.body.success).toBe(false);
      expect(res.body.error).toMatch(/14 anni/);
    }
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('returns error when nickname is already taken', async () => {
    const supabase = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'existing-id' } })
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).post('/api/auth/register').send({ nickname: 'Alice', password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Nickname già in uso' });
  });

  it('returns token and nickname on successful registration', async () => {
    const newUserId = 'new-user-id';
    const calls = [];
    const supabase = {
      from: jest.fn((table) => {
        const q = {
          select: jest.fn().mockReturnThis(),
          eq: jest.fn().mockReturnThis(),
          insert: jest.fn().mockReturnThis(),
          maybeSingle: jest.fn().mockResolvedValue({ data: null }),
          single: jest.fn().mockResolvedValue({ data: { id: newUserId }, error: null })
        };
        calls.push(table);
        return q;
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).post('/api/auth/register').send({ nickname: 'Alice', password: 'secret123', acceptTerms: true });
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('token');
    expect(res.body.data.nickname).toBe('Alice');

    // Verify the token is valid
    const decoded = jwt.verify(res.body.data.token, 'test-secret');
    expect(decoded.userId).toBe(newUserId);
    expect(decoded.nickname).toBe('Alice');
  });

  it('returns error when DB insert fails', async () => {
    const supabase = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        insert: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null }),
        single: jest.fn().mockResolvedValue({ data: null, error: { message: 'insert failed' } })
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).post('/api/auth/register').send({ nickname: 'Alice', password: 'secret123', acceptTerms: true });
    // DB messages are logged server-side, never returned to the client
    expect(res.body).toEqual({ success: false, error: GENERIC_ERROR });
  });
});

describe('POST /api/auth/login', () => {
  let app;
  beforeAll(() => { app = buildApp(); });

  it('returns error when nickname is missing', async () => {
    const res = await request(app).post('/api/auth/login').send({ password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Nickname e password richiesti' });
  });

  it('returns error when password is missing', async () => {
    const res = await request(app).post('/api/auth/login').send({ nickname: 'Alice' });
    expect(res.body).toEqual({ success: false, error: 'Nickname e password richiesti' });
  });

  it('returns error when user is not found', async () => {
    const supabase = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null })
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).post('/api/auth/login').send({ nickname: 'Ghost', password: 'secret123', acceptTerms: true });
    expect(res.body).toEqual({ success: false, error: 'Nickname o password non validi' });
  });

  it('returns error when password is wrong', async () => {
    const hash = await bcrypt.hash('correct-password', 10);
    const supabase = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'uid', nickname: 'Alice', password_hash: hash } })
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).post('/api/auth/login').send({ nickname: 'Alice', password: 'wrong-password' });
    expect(res.body).toEqual({ success: false, error: 'Nickname o password non validi' });
  });

  it('returns token and nickname on successful login', async () => {
    const hash = await bcrypt.hash('secret123', 10);
    const supabase = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: { id: 'uid-1', nickname: 'Alice', password_hash: hash } })
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).post('/api/auth/login').send({ nickname: 'Alice', password: 'secret123', acceptTerms: true });
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('token');
    expect(res.body.data.nickname).toBe('Alice');

    const decoded = jwt.verify(res.body.data.token, 'test-secret');
    expect(decoded.userId).toBe('uid-1');
    expect(decoded.nickname).toBe('Alice');
  });
});

describe('GET /api/auth/me', () => {
  let app;
  beforeAll(() => { app = buildApp(); });

  const JWT_SECRET = 'test-secret';
  const userId = 'user-me-1';
  const token = jwt.sign({ userId, nickname: 'Alice' }, JWT_SECRET);

  it('returns error when no Authorization header', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.body).toEqual({ success: false, error: 'Accesso richiesto' });
  });

  it('returns error when token is invalid', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer invalid.token');
    expect(res.body).toEqual({ success: false, error: 'Sessione non valida' });
  });

  it('returns error when user is not found in DB', async () => {
    const supabase = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: null })
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.body).toEqual({ success: false, error: 'Utente non trovato' });
  });

  it('answers 503 (not "invalid session") when the database fails, so the client keeps the account', async () => {
    const supabase = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: null, error: { message: 'db error' } })
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ success: false, error: 'Server non raggiungibile', unavailable: true });
  });

  it('returns user data on success', async () => {
    const userData = { id: userId, nickname: 'Alice', coins: 100, gems: 5, games_played: 3, max_score: 5000, max_wave: 10, created_at: '2024-01-01' };
    const supabase = {
      from: jest.fn().mockReturnValue({
        select: jest.fn().mockReturnThis(),
        eq: jest.fn().mockReturnThis(),
        maybeSingle: jest.fn().mockResolvedValue({ data: userData, error: null })
      })
    };
    getDB.mockReturnValue(supabase);

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.body).toEqual({ success: true, data: { ...userData, guest: false, termsOutdated: true } });
  });
});
