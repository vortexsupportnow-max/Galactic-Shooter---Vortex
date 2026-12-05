'use strict';

// Server-side run sessions. The game simulates runs in the browser, so the server
// cannot verify a score, but it can verify time: it records when a run starts and
// refuses results that claim more waves than the elapsed time allows. Each run id
// is single use, so one finished run cannot be submitted twice.
const { randomBytes } = require('crypto');

// Between two waves the client always waits for the wave countdown (2.6 s in
// public/js/game.js), and its game clock never runs faster than real time
// (frame dt is capped at 50 ms). So reaching wave N takes at least (N-1) × 2.6 s
// of real time; 2.5 s leaves a margin for clock and network jitter.
const MIN_MS_PER_WAVE = 2500;
// Long pauses are fine, but a run id must not live forever.
const MAX_RUN_MS = 24 * 60 * 60 * 1000;

function newRunId() {
  // Array.from works for a Node Buffer and for the sandbox's plain array
  return Array.from(randomBytes(16), b => b.toString(16).padStart(2, '0')).join('');
}

async function startRun(db, userId) {
  const runId = newRunId();
  const { error } = await db.from('users')
    .update({ run_id: runId, run_started_at: new Date().toISOString() })
    .eq('id', userId);
  if (error) throw new Error(error.message);
  return runId;
}

// Returns { ok: true } and consumes the run, or { ok: false, error }.
async function consumeRun(db, userId, runId, wave, now = Date.now()) {
  if (typeof runId !== 'string' || !/^[0-9a-f]{32}$/.test(runId)) {
    return { ok: false, error: 'Partita non registrata dal server: ricarica la pagina e riprova.' };
  }
  const { data: user, error } = await db.from('users')
    .select('run_id, run_started_at').eq('id', userId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!user || user.run_id !== runId || !user.run_started_at) {
    return { ok: false, error: 'Partita già salvata o non valida.' };
  }

  // Consume first (conditional on the same id), so two concurrent saves of one
  // run cannot both succeed, even on different server instances.
  const { data: consumed, error: consumeErr } = await db.from('users')
    .update({ run_id: null, run_started_at: null })
    .eq('id', userId).eq('run_id', runId)
    .select('id');
  if (consumeErr) throw new Error(consumeErr.message);
  if (!consumed || consumed.length !== 1) {
    return { ok: false, error: 'Partita già salvata o non valida.' };
  }

  const elapsed = now - new Date(user.run_started_at).getTime();
  if (elapsed > MAX_RUN_MS) return { ok: false, error: 'Partita scaduta.' };
  if (elapsed < (wave - 1) * MIN_MS_PER_WAVE) {
    return { ok: false, error: 'Partita rifiutata: troppo veloce per le ondate raggiunte' };
  }
  return { ok: true, elapsed };
}

module.exports = { startRun, consumeRun, MIN_MS_PER_WAVE, MAX_RUN_MS };
