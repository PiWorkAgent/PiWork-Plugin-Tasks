/**
 * Week boundaries.
 *
 * The calendar grid starts on Monday, so this is the one piece of date maths
 * the whole month grid rests on. A Sunday-start here would shift every row and
 * quietly put the weekend in two columns.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { dayKey, startOfWeekMonday, weekdayLong } from '../src/core/time.js';

const monday = (y: number, m: number, d: number): string => dayKey(startOfWeekMonday(new Date(y, m - 1, d)));

test('a week starts on the Monday before its date', () => {
  assert.equal(monday(2026, 12, 4), '2026-11-30'); // Friday
  assert.equal(monday(2026, 12, 6), '2026-11-30'); // Sunday
  assert.equal(monday(2026, 11, 30), '2026-11-30'); // Monday itself
  assert.equal(monday(2026, 12, 7), '2026-12-07'); // next Monday
});

test('the weekday heading uses the long form', () => {
  assert.equal(weekdayLong(new Date(2026, 11, 4)), '星期五');
  assert.equal(weekdayLong(new Date(2026, 11, 6)), '星期日');
});
