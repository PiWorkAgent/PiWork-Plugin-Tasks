/**
 * `stripMarkdown` is what search and the activity feed read, so it must expose
 * the words a user typed and none of the syntax they did not intend to search
 * for. The cases below are the syntax the toolbar can produce, plus the raw
 * HTML an agent might write into a note.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { stripMarkdown, taskLineIndexes, toggleTaskAtLine } from '../src/core/markdown.js';

test('headings lose their markers', () => {
  assert.equal(stripMarkdown('# 标题\n正文'), '标题 正文');
  assert.equal(stripMarkdown('### 三级 ###'), '三级');
});

test('emphasis, strike and underscores', () => {
  assert.equal(stripMarkdown('**粗体** 和 *斜体* 和 ~~删除~~'), '粗体 和 斜体 和 删除');
  assert.equal(stripMarkdown('__粗__ 与 _斜_'), '粗 与 斜');
  // `snake_case` is an identifier, not emphasis.
  assert.equal(stripMarkdown('snake_case 和 _强调_'), 'snake_case 和 强调');
});

test('links keep their label, images keep their alt text', () => {
  assert.equal(
    stripMarkdown('[链接](https://example.com) 和 ![图](https://x/y.png)'),
    '链接 和 图',
  );
  assert.equal(stripMarkdown('[引用式][ref]'), '引用式');
});

test('lists and task lists lose their markers', () => {
  assert.equal(stripMarkdown('- 一\n- 二'), '一 二');
  assert.equal(stripMarkdown('1. 一\n2) 二'), '一 二');
  assert.equal(stripMarkdown('- [ ] 未完成\n- [x] 完成'), '未完成 完成');
  assert.equal(stripMarkdown('嵌套：\n  - 子项'), '嵌套： 子项');
});

test('blockquotes lose their markers', () => {
  assert.equal(stripMarkdown('> 引用\n> 续'), '引用 续');
  assert.equal(stripMarkdown('>> 深层'), '深层');
});

test('code keeps its text and loses the fences', () => {
  assert.equal(stripMarkdown('`code` 和\n```js\nconst x = 1;\n```'), 'code 和 const x = 1;');
});

test('tables become their cell text', () => {
  assert.equal(stripMarkdown('| a | b |\n| --- | --- |\n| 1 | 2 |'), 'a b 1 2');
});

test('raw HTML is removed, including script bodies', () => {
  assert.equal(stripMarkdown('a <span>b</span> c'), 'a b c');
  assert.equal(stripMarkdown('<script>alert(1)</script>正文'), '正文');
  assert.equal(stripMarkdown('<b>粗</b>'), '粗');
});

test('entities are decoded', () => {
  assert.equal(stripMarkdown('A &amp; B &lt; C &quot;D&quot;'), 'A & B < C "D"');
});

test('CJK text survives untouched', () => {
  assert.equal(stripMarkdown('今天 **做了** 三件事'), '今天 做了 三件事');
});

test('blank lines collapse and empty input stays empty', () => {
  assert.equal(stripMarkdown('第一行\n\n第二行'), '第一行 第二行');
  assert.equal(stripMarkdown(''), '');
  assert.equal(stripMarkdown('   \n  '), '');
});

test('task lines are found in order and fenced code is ignored', () => {
  const md = `# 任务
- [ ] 第一项
  - [x] 子项
\`\`\`
- [ ] 代码里的不是任务
\`\`\`
1. [ ] 有序任务
- 普通列表`;
  assert.deepEqual(taskLineIndexes(md), [1, 2, 6]);
});

test('toggling a task line flips only that line', () => {
  const md = '- [ ] 第一项\n- [x] 第二项';
  assert.equal(toggleTaskAtLine(md, 0), '- [x] 第一项\n- [x] 第二项');
  assert.equal(toggleTaskAtLine(toggleTaskAtLine(md, 0), 0), md);
  assert.equal(toggleTaskAtLine(md, 1), '- [ ] 第一项\n- [ ] 第二项');
  // A non-task line is left untouched.
  assert.equal(toggleTaskAtLine('- 普通', 0), '- 普通');
});
