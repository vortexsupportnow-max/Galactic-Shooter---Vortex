'use strict';
const { createLocalClient } = require('../db/localDb');
const { purgeInactiveUsers, touchLastSeen, INACTIVE_DAYS } = require('../lib/inactivity');

const DAY = 24 * 60 * 60 * 1000;

test('deletes only accounts unused for 24 months, with their data', async () => {
  const db = createLocalClient(null);
  const now = Date.parse('2029-06-01T12:00:00Z');
  const ago = days => new Date(now - days * DAY).toISOString();
  const { data: old } = await db.from('users').insert({ nickname: 'Old', password_hash: 'x', last_seen_at: ago(INACTIVE_DAYS + 1) }).select('id').single();
  await db.from('users').insert({ nickname: 'Recent', password_hash: 'x', last_seen_at: ago(INACTIVE_DAYS - 1) });
  await db.from('scores').insert({ user_id: old.id, nickname: 'Old', score: 10, wave: 1 });

  expect(await purgeInactiveUsers(db, { now, force: true })).toBe(1);
  const { data: left } = await db.from('users').select('nickname');
  expect(left.map(u => u.nickname)).toEqual(['Recent']);
  const { data: scores } = await db.from('scores').select('id').eq('user_id', old.id);
  expect(scores).toEqual([]);
});

test('a login moves the clock forward and the purge is throttled', async () => {
  const db = createLocalClient(null);
  const { data: u } = await db.from('users').insert({ nickname: 'Back', password_hash: 'x', last_seen_at: '2020-01-01T00:00:00Z' }).select('id').single();
  await touchLastSeen(db, u.id);
  expect(await purgeInactiveUsers(db, { force: true })).toBe(0);
  expect(await purgeInactiveUsers(db)).toBeNull(); // ran moments ago
});

test('never throws on a database error', async () => {
  const broken = { from: () => { throw new Error('column last_seen_at does not exist'); } };
  await expect(purgeInactiveUsers(broken, { force: true })).resolves.toBeNull();
  await expect(touchLastSeen(broken, 1)).resolves.toBeUndefined();
});
