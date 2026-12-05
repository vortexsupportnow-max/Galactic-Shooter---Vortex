'use strict';

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));

process.env.JWT_SECRET = 'test-secret';

const jwt = require('jsonwebtoken');
const { getDB } = require('../../db/database');
const authMiddleware = require('../../middleware/auth');

function makeRes() {
  const res = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
}

function mockUserLookup(result) {
  const query = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue(result)
  };
  getDB.mockReturnValue({ from: jest.fn().mockReturnValue(query) });
  return query;
}

describe('authMiddleware', () => {
  const JWT_SECRET = 'test-secret';
  const validPayload = { userId: 'user-1', nickname: 'Tester' };

  beforeEach(() => jest.clearAllMocks());

  it('returns 401 when Authorization header is missing', async () => {
    const req = { headers: {} };
    const res = makeRes();
    const next = jest.fn();
    await authMiddleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Accesso richiesto' });
    expect(next).not.toHaveBeenCalled();
    expect(getDB).not.toHaveBeenCalled();
  });

  it('returns 401 when Authorization header has no bearer token', async () => {
    const req = { headers: { authorization: 'Bearer ' } };
    const res = makeRes();
    const next = jest.fn();
    await authMiddleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Sessione non valida' });
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when token is invalid', async () => {
    const req = { headers: { authorization: 'Bearer not.a.valid.token' } };
    const res = makeRes();
    const next = jest.fn();
    await authMiddleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Sessione non valida' });
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when token is signed with wrong secret', async () => {
    const token = jwt.sign(validPayload, 'wrong-secret');
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = makeRes();
    const next = jest.fn();
    await authMiddleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Sessione non valida' });
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 401 when token is expired', async () => {
    const token = jwt.sign(validPayload, JWT_SECRET, { expiresIn: -1 });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = makeRes();
    const next = jest.fn();
    await authMiddleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Sessione non valida' });
    expect(next).not.toHaveBeenCalled();
  });

  it('rejects a valid JWT when its account no longer exists', async () => {
    mockUserLookup({ data: null, error: null });
    const token = jwt.sign(validPayload, JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = makeRes();
    const next = jest.fn();
    await authMiddleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({ success: false, error: 'Sessione non valida' });
    expect(next).not.toHaveBeenCalled();
  });

  it('returns 503 instead of treating a database failure as a deleted account', async () => {
    mockUserLookup({ data: null, error: { message: 'database unavailable' } });
    const token = jwt.sign(validPayload, JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = makeRes();
    const next = jest.fn();
    await authMiddleware(req, res, next);
    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: 'Accesso temporaneamente non disponibile'
    });
    expect(next).not.toHaveBeenCalled();
  });

  it('calls next() and attaches decoded payload when token and account are valid', async () => {
    mockUserLookup({ data: { id: validPayload.userId }, error: null });
    const token = jwt.sign(validPayload, JWT_SECRET);
    const req = { headers: { authorization: `Bearer ${token}` } };
    const res = makeRes();
    const next = jest.fn();
    await authMiddleware(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.user).toMatchObject(validPayload);
    expect(res.status).not.toHaveBeenCalled();
  });
});
