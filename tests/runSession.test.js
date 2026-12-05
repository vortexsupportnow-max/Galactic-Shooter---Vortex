'use strict';

// Run sessions against the real in-memory local database.
const { createLocalClient } = require('../db/localDb');
const { startRun, consumeRun, MIN_MS_PER_WAVE } = require('../lib/runSession');

let db;
let userId;

beforeEach(async () => {
  db = createLocalClient(null);
  const { data } = await db.from('users').insert({ nickname: 'Runner', password_hash: 'x' }).select('id').single();
  userId = data.id;
});

const startedAt = async () =>
  new Date((await db.from('users').select('run_started_at').eq('id', userId).single()).data.run_started_at).getTime();

test('a started run can be saved once, after enough time', async () => {
  const runId = await startRun(db, userId);
  expect(runId).toMatch(/^[0-9a-f]{32}$/);
  const t0 = await startedAt();

  const first = await consumeRun(db, userId, runId, 10, t0 + 10 * MIN_MS_PER_WAVE);
  expect(first).toEqual({ ok: true, elapsed: expect.any(Number) });

  const replay = await consumeRun(db, userId, runId, 10, t0 + 10 * MIN_MS_PER_WAVE);
  expect(replay.ok).toBe(false);
});

test('rejects a run that claims more waves than the elapsed time allows', async () => {
  const runId = await startRun(db, userId);
  const t0 = await startedAt();
  // wave 40 needs at least 39 × 2.5 s ≈ 97 s
  const res = await consumeRun(db, userId, runId, 40, t0 + 20 * 1000);
  expect(res).toEqual({ ok: false, error: expect.stringMatching(/troppo veloce/) });
  // and the run is spent: no retry with a later timestamp
  expect((await consumeRun(db, userId, runId, 40, t0 + 3600e3)).ok).toBe(false);
});

test('wave 1 can be saved right away (early game over)', async () => {
  const runId = await startRun(db, userId);
  expect(await consumeRun(db, userId, runId, 1, await startedAt())).toEqual({ ok: true, elapsed: 0 });
});

test('missing, malformed or superseded run ids are rejected', async () => {
  expect((await consumeRun(db, userId, undefined, 1)).ok).toBe(false);
  expect((await consumeRun(db, userId, 'not-an-id', 1)).ok).toBe(false);

  const old = await startRun(db, userId);
  const current = await startRun(db, userId); // starting a new run replaces the old one
  expect((await consumeRun(db, userId, old, 1)).ok).toBe(false);
  expect((await consumeRun(db, userId, current, 1)).ok).toBe(true);
});

test('runs older than a day expire', async () => {
  const runId = await startRun(db, userId);
  const res = await consumeRun(db, userId, runId, 5, (await startedAt()) + 25 * 3600e3);
  expect(res).toEqual({ ok: false, error: 'Partita scaduta.' });
});
