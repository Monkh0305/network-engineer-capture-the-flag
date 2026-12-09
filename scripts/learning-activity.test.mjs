import assert from 'node:assert/strict';
import { test } from 'node:test';
import { activityDate, learningActivityDays, userActivityDays } from '../server/learning-activity.ts';

test('activity uses Bangkok midnight and counts each recorded event', () => {
  assert.equal(activityDate('2026-10-05T17:00:00Z'), '2026-10-06');
  const days = learningActivityDays(['2026-10-05T16:59:59Z', '2026-10-05T17:00:00Z', '2026-10-06T01:00:00Z', '2026-10-07T01:00:00Z'], '2026-10-06');
  assert.equal(days.length, 365);
  assert.deepEqual(days.at(-1), { date: '2026-10-06', count: 2 });
  assert.deepEqual(days.at(-2), { date: '2026-10-05', count: 1 });
  assert.equal(days.reduce((sum, day) => sum + day.count, 0), 3);
});

test('365-day range handles leap years and empty histories without fake activity', () => {
  const days = learningActivityDays([], '2024-03-01');
  assert.equal(days.length, 365);
  assert.deepEqual(days.at(-2), { date: '2024-02-29', count: 0 });
  assert.ok(days.every(day => day.count === 0));
  assert.equal(new Set(days.map(day => day.date)).size, 365);
});

test('admin calendar counts each user once per Bangkok day and once across the full period', () => {
  const result = userActivityDays([
    { userId: 1, timestamp: '2026-10-05T17:00:00Z' },
    { userId: 1, timestamp: '2026-10-06T01:00:00Z' },
    { userId: 2, timestamp: '2026-10-06T02:00:00Z' },
    { userId: 1, timestamp: '2026-10-05T01:00:00Z' },
    { userId: 3, timestamp: '2026-10-07T01:00:00Z' },
    { userId: 4, timestamp: '2024-01-01T01:00:00Z' },
  ], '2026-10-06');
  assert.equal(result.days.at(-1).count, 2);
  assert.equal(result.days.at(-2).count, 1);
  assert.equal(result.uniqueUsers, 2);
});
