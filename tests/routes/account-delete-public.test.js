'use strict';

jest.mock('../../db/database', () => ({
  getDB: jest.fn(),
  initDB: jest.fn().mockResolvedValue(undefined)
}));
jest.mock('../../lib/recoveryCode', () => ({
  generateRecoveryCode: jest.fn(),
  hashRecoveryCode: jest.fn(),
  verifyRecoveryCode: jest.fn()
}));

const request = require('supertest');
const express = require('express');
const { getDB } = require('../../db/database');
const { verifyRecoveryCode } = require('../../lib/recoveryCode');
const authRouter = require('../../routes/auth');

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRouter);
  return app;
}

function setupDatabase({ user = { id: 'user-1', recovery_hash: 'stored-hash' }, lookupError = null, deleteResult = [{ id: 'user-1' }], deleteError = null } = {}) {
  const deletion = {
    eq: jest.fn().mockReturnThis(),
    select: jest.fn().mockResolvedValue({ data: deleteResult, error: deleteError })
  };
  const lookup = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: jest.fn().mockResolvedValue({ data: user, error: lookupError }),
    delete: jest.fn().mockReturnValue(deletion)
  };
  getDB.mockReturnValue({ from: jest.fn().mockReturnValue(lookup) });
  return { lookup, deletion };
}

describe('POST /api/auth/account/delete-request', () => {
  let app;
  beforeAll(() => { app = buildApp(); });
  beforeEach(() => {
    jest.clearAllMocks();
    verifyRecoveryCode.mockResolvedValue(true);
  });

  it('deletes the account only after recovery-code verification and explicit confirmation', async () => {
    const { deletion } = setupDatabase();
    const res = await request(app).post('/api/auth/account/delete-request')
      .send({ nickname: 'PilotOne', code: 'VRTX-AAAA-BBBB-CCCC', confirmation: 'ELIMINA' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, message: 'Account eliminato.' });
    expect(verifyRecoveryCode).toHaveBeenCalledWith('VRTX-AAAA-BBBB-CCCC', 'stored-hash');
    expect(deletion.eq).toHaveBeenNthCalledWith(1, 'id', 'user-1');
    expect(deletion.eq).toHaveBeenNthCalledWith(2, 'recovery_hash', 'stored-hash');
  });

  it('does not delete when the recovery code is invalid', async () => {
    const { lookup } = setupDatabase();
    verifyRecoveryCode.mockResolvedValue(false);
    const res = await request(app).post('/api/auth/account/delete-request')
      .send({ nickname: 'PilotOne', code: 'VRTX-WRNG-WRNG-WRNG', confirmation: 'ELIMINA' });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(lookup.delete).not.toHaveBeenCalled();
  });

  it('uses the dummy hash for an unknown nickname and returns a generic error', async () => {
    setupDatabase({ user: null });
    const res = await request(app).post('/api/auth/account/delete-request')
      .send({ nickname: 'Unknown', code: 'VRTX-AAAA-BBBB-CCCC', confirmation: 'ELIMINA' });

    expect(res.status).toBe(400);
    expect(verifyRecoveryCode).toHaveBeenCalledWith(
      'VRTX-AAAA-BBBB-CCCC',
      expect.stringMatching(/^\$2[aby]\$/)
    );
    expect(res.body.error).toMatch(/Dati non validi/);
  });

  it('requires the exact deletion confirmation', async () => {
    setupDatabase();
    const res = await request(app).post('/api/auth/account/delete-request')
      .send({ nickname: 'PilotOne', code: 'VRTX-AAAA-BBBB-CCCC', confirmation: 'DELETE' });

    expect(res.status).toBe(400);
    expect(getDB).not.toHaveBeenCalled();
  });

  it('does not report success when the account changes before deletion', async () => {
    setupDatabase({ deleteResult: [] });
    const res = await request(app).post('/api/auth/account/delete-request')
      .send({ nickname: 'PilotOne', code: 'VRTX-AAAA-BBBB-CCCC', confirmation: 'ELIMINA' });

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });
});
