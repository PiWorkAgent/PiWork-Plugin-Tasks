/**
 * Toolbar transforms, pinned by offsets.
 *
 * The value is the easy half; the half that makes a toolbar feel broken is the
 * selection afterwards — a bold button that leaves the caret outside the word,
 * or a list toggle that swallows the next line. Each case asserts both.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  insertCode,
  insertLink,
  insertTimestamp,
  toggleBlockquote,
  toggleBulletList,
  toggleHeading,
  toggleOrderedList,
  toggleTaskList,
  wrapInline,
} from '../src/ui/panel/markdown-editor.js';

test('bold wraps a selection and toggles off', () => {
  const on = wrapInline('hello', 0, 5, '**', '粗体');
  assert.deepEqual(on, { value: '**hello**', start: 2, end: 7 });

  const off = wrapInline(on.value, on.start, on.end, '**', '粗体');
  assert.deepEqual(off, { value: 'hello', start: 0, end: 5 });
});

test('bold with no selection inserts a placeholder and selects it', () => {
  assert.deepEqual(wrapInline('ab', 1, 1, '**', '粗体'), {
    value: 'a**粗体**b',
    start: 3,
    end: 5,
  });
});

test('selecting the markers too still unwraps', () => {
  assert.deepEqual(wrapInline('**hello**', 0, 9, '**', '粗体'), {
    value: 'hello',
    start: 0,
    end: 5,
  });
});

test('heading adds, replaces and removes', () => {
  assert.deepEqual(toggleHeading('标题', 0, 0, 2), {
    value: '## 标题',
    start: 3,
    end: 3,
  });
  assert.deepEqual(toggleHeading('### 标题', 0, 6, 2), {
    value: '## 标题',
    start: 0,
    end: 5,
  });
  assert.deepEqual(toggleHeading('## 标题', 0, 5, 2), {
    value: '标题',
    start: 0,
    end: 2,
  });
});

test('bullet list toggles every touched line', () => {
  const on = toggleBulletList('一\n二', 0, 3);
  assert.deepEqual(on, { value: '- 一\n- 二', start: 2, end: 7 });
  const off = toggleBulletList(on.value, 0, on.value.length);
  assert.equal(off.value, '一\n二');
});

test('ordered list numbers the lines and removes on second click', () => {
  const on = toggleOrderedList('一\n二\n三', 0, 5);
  assert.equal(on.value, '1. 一\n2. 二\n3. 三');
  const off = toggleOrderedList(on.value, 0, on.value.length);
  assert.equal(off.value, '一\n二\n三');
});

test('task list normalizes and toggles off', () => {
  const on = toggleTaskList('一\n二', 0, 3);
  assert.equal(on.value, '- [ ] 一\n- [ ] 二');
  const off = toggleTaskList(on.value, 0, on.value.length);
  assert.equal(off.value, '一\n二');
});

test('converting a bullet to a task keeps the text', () => {
  const on = toggleTaskList('- 一', 0, 3);
  assert.equal(on.value, '- [ ] 一');
});

test('blockquote toggles every touched line', () => {
  const on = toggleBlockquote('一\n二', 0, 3);
  assert.equal(on.value, '> 一\n> 二');
  const off = toggleBlockquote(on.value, 0, on.value.length);
  assert.equal(off.value, '一\n二');
});

test('indentation survives line prefixes', () => {
  const result = toggleBulletList('  一\n  二', 0, 7);
  assert.equal(result.value, '  - 一\n  - 二');
});

test('a collapsed selection formats the caret line only', () => {
  const result = toggleBulletList('a\nb', 2, 2);
  assert.equal(result.value, 'a\n- b');
});

test('links wrap the selection and select the URL placeholder', () => {
  const result = insertLink('abc文字def', 3, 5);
  assert.equal(result.value, 'abc[文字](https://)def');
  assert.equal(result.value.slice(result.start, result.end), 'https://');
});

test('links with no selection use a placeholder label', () => {
  const result = insertLink('ab', 1, 1);
  assert.equal(result.value, 'a[链接](https://)b');
  assert.equal(result.value.slice(result.start, result.end), 'https://');
});

test('code: inline for one line, fenced for several, empty for none', () => {
  assert.equal(insertCode('abc', 0, 3).value, '`abc`');

  const multi = insertCode('x\ny', 0, 3);
  assert.equal(multi.value, '```\nx\ny\n```');
  assert.equal(multi.value.slice(multi.start, multi.end), 'x\ny');

  const empty = insertCode('', 0, 0);
  assert.equal(empty.value, '```\n\n```');
  assert.equal(empty.start, 4);
  assert.equal(empty.end, 4);
});

test('timestamp inserts HH:MM and a trailing space', () => {
  const at = new Date(2026, 11, 5, 9, 5);
  assert.deepEqual(insertTimestamp('', 0, 0, at), {
    value: '09:05 ',
    start: 6,
    end: 6,
  });
  assert.deepEqual(insertTimestamp('abc', 0, 0, at), {
    value: '09:05 abc',
    start: 6,
    end: 6,
  });
});

test('timestamp separates itself from text and replaces a selection', () => {
  const at = new Date(2026, 11, 5, 21, 30);
  assert.deepEqual(insertTimestamp('abc', 3, 3, at), {
    value: 'abc 21:30 ',
    start: 10,
    end: 10,
  });
  assert.deepEqual(insertTimestamp('abc', 1, 2, at), {
    value: 'a 21:30 c',
    start: 8,
    end: 8,
  });
  // After a newline no extra space is needed.
  assert.deepEqual(insertTimestamp('x\nabc', 2, 2, at), {
    value: 'x\n21:30 abc',
    start: 8,
    end: 8,
  });
});
