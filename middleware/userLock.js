'use strict';

// Every currency mutation in this app is a read-then-write, so two requests of
// the same player that overlap could both read the same balance and both spend
// it, or both see a reward as unclaimed and both pay it. This middleware lets
// only one such request per player run at a time, whatever the route:
//   1. an in-process set (instant, covers one server instance);
//   2. a lock row in Postgres (user_try_lock / user_unlock in db/schema.sql),
//      shared by every serverless instance.
// A second request waits up to WAIT_MS for the first to finish, then gives up
// with a friendly error. The DB lock expires by itself after LOCK_MS, so a
// crashed request can never block a player for long.
const crypto = require('crypto');
const { getDB } = require('../db/database');

const ACTIVE = new Set();
const WAIT_MS = 4000;
const STEP_MS = 120;
const LOCK_MS = 20000;

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function dbTryLock(db, userId, token) {
  try {
    const r = await db.rpc('user_try_lock', { p_user_id: userId, p_token: token, p_ms: LOCK_MS });
    const { data, error } = r || {};
    // Schema not updated yet (or a test mock): fall back to the in-process
    // lock instead of refusing every purchase.
    if (error || typeof data !== 'boolean') return { ok: true, held: false };
    return { ok: data === true, held: data === true };
  } catch (e) {
    return { ok: true, held: false };
  }
}

function userLock(_name) {
  return async function userLockMiddleware(req, res, next) {
    const userId = req.user && req.user.userId;
    if (!userId) return next();

    const key = String(userId);
    const token = crypto.randomBytes(12).toString('hex');
    const deadline = Date.now() + WAIT_MS;
    let db = null;
    try { db = getDB(); } catch (e) { db = null; }

    let held = false;
    for (;;) {
      if (!ACTIVE.has(key)) {
        ACTIVE.add(key);
        const r = db && typeof db.rpc === 'function' ? await dbTryLock(db, userId, token) : { ok: true, held: false };
        if (r.ok) { held = r.held; break; }
        ACTIVE.delete(key);
      }
      if (Date.now() >= deadline) {
        return res.json({ success: false, error: 'Richiesta già in corso, riprova tra un attimo' });
      }
      await sleep(STEP_MS);
    }

    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      ACTIVE.delete(key);
      if (held) Promise.resolve(db.rpc('user_unlock', { p_user_id: userId, p_token: token })).catch(() => {});
    };
    res.on('finish', release);
    res.on('close', release);

    next();
  };
}

module.exports = userLock;
