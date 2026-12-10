/**
 * The undated backlog's ordering and age labels.
 *
 * These decide what the 未排期 sheet puts first and how old it says a thing is,
 * which is exactly the information that makes a backlog get drained rather
 * than ignored. Pure functions on a fake clock, like the rest of core.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { backlogAgeDays, backlogAgeLabel, groupBacklog } from '../src/core/backlog.js';
import type { ViewItem } from '../src/core/view.js';
import { toLocalIso } from '../src/core/time.js';

const at = (y: number, mo: number, d: number, h = 0, mi = 0): Date =>
  new Date(y, mo - 1, d, h, mi, 0, 0);

function view(over: Partial<ViewItem> = {}): ViewItem {
  return {
    id: 'i1',
    title: 't',
    createdAt: toLocalIso(at(2026, 9, 1, 23, 30)),
    allDay: true,
    repeatLabel: '',
    triggers: [],
    triggerLabels: [],
    done: false,
    occurrenceKey: 'once',
    whenLabel: '无日期',
    group: 'undated',
    ...over,
  };
}

test('backlog age counts calendar days, not 24-hour spans', () => {
  const createdAt = toLocalIso(at(2026, 9, 30, 23, 30));
  assert.equal(backlogAgeDays(createdAt, at(2026, 10, 1, 0, 15)), 1);
  assert.equal(backlogAgeDays(createdAt, at(2026, 9, 30, 23, 59)), 0);
});

test('a clock skew into the future clamps to today', () => {
  assert.equal(backlogAgeDays(toLocalIso(at(2026, 10, 2)), at(2026, 10, 1)), 0);
});

test('age labels cover today, days, weeks and months', () => {
  const now = at(2026, 10, 1, 12);
  assert.equal(backlogAgeLabel(toLocalIso(at(2026, 10, 1, 8)), now), '今天放的');
  assert.equal(backlogAgeLabel(toLocalIso(at(2026, 9, 30, 23)), now), '昨天放的');
  assert.equal(backlogAgeLabel(toLocalIso(at(2026, 9, 28, 9)), now), '放了 3 天');
  assert.equal(backlogAgeLabel(toLocalIso(at(2026, 9, 17, 9)), now), '放了 2 周');
  assert.equal(backlogAgeLabel(toLocalIso(at(2026, 7, 20, 9)), now), '放了 2 个月');
});

test('the current workspace comes first, global last, oldest first inside a group', () => {
  const items = [
    view({ id: 'b-new', workspaceId: '/p/b', createdAt: toLocalIso(at(2026, 9, 2)) }),
    view({ id: 'b-old', workspaceId: '/p/b', createdAt: toLocalIso(at(2026, 9, 1)) }),
    view({ id: 'a1', workspaceId: '/p/a', createdAt: toLocalIso(at(2026, 9, 3)) }),
    view({ id: 'none', createdAt: toLocalIso(at(2026, 9, 4)) }),
  ];

  const groups = groupBacklog(items, '/p/b');
  assert.deepEqual(groups.map((g) => g.label), ['b', 'a', '全局']);
  assert.deepEqual(groups.map((g) => g.current), [true, false, false]);
  assert.deepEqual(groups[0]!.items.map((i) => i.id), ['b-old', 'b-new']);
});

test('global stays last even when no workspace is current', () => {
  const items = [
    view({ id: 'none' }),
    view({ id: 'a1', workspaceId: '/p/a' }),
  ];
  assert.deepEqual(groupBacklog(items, null).map((g) => g.label), ['a', '全局']);
});
