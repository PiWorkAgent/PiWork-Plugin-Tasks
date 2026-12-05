/**
 * The editor's undo stack.
 *
 * Two behaviours are easy to get subtly wrong: a typing burst must collapse
 * into one undo step (otherwise a sentence takes forty undos), while a toolbar
 * edit must *not* collapse into the typing around it (otherwise undo skips the
 * formatting change the user just made). Both are pinned here.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  canRedo,
  canUndo,
  initHistory,
  record,
  redo,
  undo,
  COALESCE_MS,
} from '../src/ui/panel/note-history.js';

const snap = (value: string, start = 0, end = start) => ({ value, start, end });

test('a fresh history has nothing to undo or redo', () => {
  const history = initHistory(snap('', 0, 0));
  assert.equal(canUndo(history), false);
  assert.equal(canRedo(history), false);
  assert.equal(undo(history), null);
  assert.equal(redo(history), null);
});

test('typing inside the coalesce window is one undo step', () => {
  let history = initHistory(snap('', 0, 0));
  history = record(history, snap('a', 1, 1), { coalesce: true, now: 1000 });
  history = record(history, snap('ab', 2, 2), { coalesce: true, now: 1100 });

  assert.equal(history.items.length, 2);
  assert.equal(history.items[1].value, 'ab');

  const back = undo(history);
  assert.ok(back);
  assert.equal(back.snapshot.value, '');
  assert.equal(back.history.index, 0);

  const forward = redo(back.history);
  assert.ok(forward);
  assert.equal(forward.snapshot.value, 'ab');
});

test('a pause starts a new undo step', () => {
  let history = initHistory(snap('', 0, 0));
  history = record(history, snap('a', 1, 1), { coalesce: true, now: 1000 });
  history = record(history, snap('ab', 2, 2), {
    coalesce: true,
    now: 1000 + COALESCE_MS + 1,
  });
  assert.equal(history.items.length, 3);

  const once = undo(history);
  assert.ok(once);
  assert.equal(once.snapshot.value, 'a');
});

test('toolbar edits never collapse into typing', () => {
  let history = initHistory(snap('hello', 5, 5));
  history = record(history, snap('**hello**', 7, 9), { coalesce: false, now: 1000 });
  history = record(history, snap('**hello**!', 10, 10), { coalesce: true, now: 1001 });

  assert.equal(history.items.length, 3);

  const back = undo(history);
  assert.ok(back);
  assert.equal(back.snapshot.value, '**hello**');

  const further = back && undo(back.history);
  assert.ok(further);
  assert.equal(further.snapshot.value, 'hello');
});

test('typing after undo drops the redo branch', () => {
  let history = initHistory(snap('', 0, 0));
  history = record(history, snap('a', 1, 1), { coalesce: true, now: 1000 });
  const back = undo(history);
  assert.ok(back);
  assert.equal(canRedo(back.history), true);

  const branched = record(back.history, snap('b', 1, 1), { coalesce: true, now: 2000 });
  assert.equal(canRedo(branched), false);
  const forward = redo(branched);
  assert.equal(forward, null);
  assert.equal(branched.items.at(-1)?.value, 'b');
});

test('snapshots carry the selection', () => {
  let history = initHistory(snap('hello', 0, 0));
  history = record(history, snap('**hello**', 2, 7), { coalesce: false, now: 1000 });
  const back = undo(history);
  assert.ok(back);
  assert.deepEqual(back.snapshot, snap('hello', 0, 0));
  const forward = redo(back.history);
  assert.ok(forward);
  assert.deepEqual(forward.snapshot, snap('**hello**', 2, 7));
});
