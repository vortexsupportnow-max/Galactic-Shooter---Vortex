'use strict';

// Storage limitation (art. 5.1.e GDPR): accounts nobody has used for 24 months
// are deleted, with everything hanging off them (ON DELETE CASCADE). Stated in
// the privacy notice. "Used" = a login or an app start with a saved session
// (GET /auth/me), both stamp users.last_seen_at.

const INACTIVE_DAYS = 730; // 24 months
// Guest accounts (no nickname/password chosen, see POST /auth/guest) go sooner
const GUEST_INACTIVE_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;
// The purge rides on the daily /api/health cron; no need to run it more often.
const PURGE_EVERY_MS = 6 * 60 * 60 * 1000;

let lastPurgeAt = 0;

// Best effort: a missing column (db/schema.sql not re-run yet) or a hiccup must
// never break a login.
async function touchLastSeen(db, userId) {
  try {
    const { error } = await db.from('users').update({ last_seen_at: new Date().toISOString() }).eq('id', userId);
    if (error) console.warn('[inactivity] last_seen_at not saved:', error.message);
  } catch (err) {
    console.warn('[inactivity] last_seen_at not saved:', err && err.message);
  }
}

// Returns how many accounts were deleted, or null when it did not run / failed.
// If last_seen_at does not exist yet the filter errors out and nothing is
// deleted; when the column is added, existing rows get NOW() (see schema.sql),
// so no account can be purged the day this ships.
async function purgeInactiveUsers(db, { now = Date.now(), force = false } = {}) {
  if (!force && now - lastPurgeAt < PURGE_EVERY_MS) return null;
  lastPurgeAt = now;
  try {
    const cutoff = new Date(now - INACTIVE_DAYS * DAY_MS).toISOString();
    const { data, error } = await db.from('users').delete().lt('last_seen_at', cutoff).select('id');
    if (error) {
      console.warn('[inactivity] purge skipped:', error.message);
      return null;
    }
    let count = (data || []).length;
    if (count) console.log(`[inactivity] deleted ${count} account(s) inactive for ${INACTIVE_DAYS} days`);
    const guestCutoff = new Date(now - GUEST_INACTIVE_DAYS * DAY_MS).toISOString();
    const { data: guests, error: guestErr } = await db.from('users').delete()
      .eq('is_guest', true).lt('last_seen_at', guestCutoff).select('id');
    if (guestErr) console.warn('[inactivity] guest purge skipped:', guestErr.message);
    else if ((guests || []).length) {
      console.log(`[inactivity] deleted ${guests.length} guest account(s) unused for ${GUEST_INACTIVE_DAYS} days`);
      count += guests.length;
    }
    return count;
  } catch (err) {
    console.warn('[inactivity] purge skipped:', err && err.message);
    return null;
  }
}

module.exports = { INACTIVE_DAYS, GUEST_INACTIVE_DAYS, touchLastSeen, purgeInactiveUsers };
