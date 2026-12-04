/**
 * Lunar conversion, pinned against dates whose lunar values are unambiguous.
 *
 * The conversion is table-driven and the table is the sort of thing that fails
 * by one bit — a single month length typo shifts every date after it. These
 * checks are deliberately spread across the range (epoch, leap month, festival
 * days, the two dates the reference calendar shows) so an error cannot hide in
 * one decade.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { toLunar, lunarLabel } from '../src/core/lunar.js';

const day = (y: number, m: number, d: number): Date => new Date(y, m - 1, d);

function lunar(y: number, m: number, d: number) {
  const value = toLunar(day(y, m, d));
  assert.ok(value, `${y}-${m}-${d} should be in range`);
  return value;
}

test('the table anchor is 1900 正月初一', () => {
  const d = lunar(1900, 1, 31);
  assert.equal(d.year, 1900);
  assert.equal(d.month, 1);
  assert.equal(d.day, 1);
  assert.equal(d.label, '春节');
});

test('spring festival dates land on 正月初一', () => {
  for (const [y, m, d] of [
    [2024, 2, 10],
    [2025, 1, 29],
    [2026, 2, 17],
    [2027, 2, 6],
  ] as const) {
    const value = lunar(y, m, d);
    assert.equal(value.month, 1, `${y} 春节月`);
    assert.equal(value.day, 1, `${y} 春节日`);
    assert.equal(value.isLeapMonth, false);
  }
});

test('the reference calendar month converts correctly', () => {
  // 2026-10-05 is 八月廿五 in the screenshot; 10-10 is 九月初一.
  const a = lunar(2026, 10, 5);
  assert.equal(a.month, 8);
  assert.equal(a.day, 25);
  assert.equal(a.label, '廿五');

  const b = lunar(2026, 10, 10);
  assert.equal(b.month, 9);
  assert.equal(b.day, 1);
  assert.equal(b.label, '九月');
});

test('lunar festivals replace the day label', () => {
  assert.equal(lunar(2026, 9, 25).label, '中秋');
  assert.equal(lunar(2026, 6, 19).label, '端午');
  assert.equal(lunar(2026, 3, 3).label, '元宵');
  assert.equal(lunar(2026, 8, 19).label, '七夕');
});

test('new year\'s eve is the day before 正月初一', () => {
  const eve = lunar(2027, 2, 5);
  assert.equal(eve.month, 12);
  assert.equal(eve.day, 29);
  assert.equal(eve.label, '除夕');
});

test('a leap month is reported as one', () => {
  // 2033 has 闰十一月; 12-22 is its first day.
  const d = lunar(2033, 12, 22);
  assert.equal(d.month, 11);
  assert.equal(d.day, 1);
  assert.equal(d.isLeapMonth, true);
  assert.equal(d.label, '闰冬月');
});

test('solar festivals and 清明 are labelled', () => {
  assert.equal(lunar(2026, 10, 1).label, '国庆');
  assert.equal(lunar(2026, 4, 5).label, '清明');
  assert.equal(lunar(2026, 1, 1).label, '元旦');
});

test('outside the table range there is no lunar date', () => {
  assert.equal(toLunar(day(1899, 12, 31)), null);
  assert.equal(toLunar(day(2101, 1, 1)), null);
  assert.equal(lunarLabel(day(1800, 1, 1)), '');
});
