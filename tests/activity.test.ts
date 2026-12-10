/**
 * The unified activity feed.
 *
 * The interesting cases are the ones a user would notice only when looking for
 * something: a completed to-do that vanished with its item, an all-day item
 * filed as a task, and runs/completions/notes interleaving in one timeline.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { buildActivity } from '../src/core/activity.js';
import { toLocalIso } from '../src/core/time.js';
import type { Item, RunRecord } from '../src/core/types.js';

const at = (d: number, h = 0, m = 0): string => toLocalIso(new Date(2026, 11, d, h, m, 0));

function item(over: Partial<Item> = {}): Item {
  return {
    id: 'i1',
    title: '事项',
    createdAt: at(1),
    completions: [],
    triggers: [],
    ...over,
  };
}

function run(over: Partial<RunRecord> = {}): RunRecord {
  return {
    key: 'r1',
    itemId: 'i1',
    itemTitle: '事项',
    occurrenceKey: 'once',
    triggerId: 't1',
    dueAt: at(4, 9),
    firedAt: at(4, 9),
    action: 'notify',
    status: 'ok',
    ...over,
  };
}

test('runs, completions and note updates interleave newest first', () => {
  const entries = buildActivity(
    [
      item({ id: 'task', title: '站会', start: at(2, 9), allDay: false }),
      item({ id: 'todo', title: '写周报', start: at(2), allDay: true }),
      item({ id: 'plain', title: '买咖啡' }),
    ],
    [run({ key: 'r1', itemId: 'task', itemTitle: '站会', dueAt: at(4, 9), firedAt: at(4, 9) })],
    {
      '2026-12-04': [
        { id: 'n1', text: '今天写了一段', createdAt: at(4, 12, 30), updatedAt: at(4, 12, 30) },
      ],
    },
    {
      'task|2026-12-04T09:00:00+08:00': at(4, 9, 5),
      'todo|2026-12-04T00:00:00+08:00': at(4, 10),
      'plain|once': at(4, 11),
      'deleted|once': at(4, 13),
    },
  );

  assert.deepEqual(
    entries.map((e) => e.kind),
    ['note', 'completed', 'completed', 'completed', 'run'],
  );
  assert.equal(entries[0]!.kind === 'note' && entries[0].text, '今天写了一段');
  // A deleted item's completion has no title to show and is dropped.
  assert.equal(entries.some((e) => e.kind === 'completed' && e.title === '事项'), false);
});

test('a completion remembers whether it was a task or a to-do', () => {
  const entries = buildActivity(
    [
      item({ id: 'task', title: '站会', start: at(2, 9), allDay: false }),
      item({ id: 'todo', title: '写周报', start: at(2), allDay: true }),
      item({ id: 'plain', title: '买咖啡' }),
    ],
    [],
    {},
    {
      'task|once': at(4, 9),
      'todo|once': at(4, 10),
      'plain|once': at(4, 11),
    },
  );

  const byTitle = new Map(entries.map((e) => [e.kind === 'completed' ? e.title : '', e]));
  const task = byTitle.get('站会');
  const todo = byTitle.get('写周报');
  const plain = byTitle.get('买咖啡');
  assert.ok(task?.kind === 'completed' && task.hasTime && !task.allDay);
  assert.ok(todo?.kind === 'completed' && todo.hasTime && todo.allDay);
  assert.ok(plain?.kind === 'completed' && !plain.hasTime && !plain.allDay);
});

test('a run uses its fired time, or the due time when it never ran', () => {
  const entries = buildActivity(
    [item({ id: 'i1', title: '回顾' })],
    [
      run({ key: 'ok', dueAt: at(4, 9), firedAt: at(4, 9, 1) }),
      run({ key: 'missed', dueAt: at(3, 9), firedAt: undefined, status: 'missed' }),
    ],
    {},
    {},
  );

  const runs = entries.filter((e) => e.kind === 'run');
  assert.equal(runs.length, 2);
  const ok = runs.find((e) => e.kind === 'run' && e.run.key === 'ok');
  const missed = runs.find((e) => e.kind === 'run' && e.run.key === 'missed');
  assert.equal(ok?.kind === 'run' && ok.at, at(4, 9, 1));
  assert.equal(missed?.kind === 'run' && missed.at, at(3, 9));
});

test('empty notes and unknown completion keys are ignored', () => {
  const entries = buildActivity(
    [item({ id: 'i1' })],
    [],
    {
      '2026-12-04': [{ id: 'n1', text: '   ', createdAt: at(4), updatedAt: at(4) }],
      '2026-12-05': [],
    },
    { 'nope': at(4), 'i1': at(4) },
  );
  assert.deepEqual(entries, []);
});
