#!/usr/bin/env node
/**
 * Drive the built backend with a fake host port — no Electron, no app.
 *
 * This runs `dist/main.mjs`, the artifact that actually ships, against a stub
 * that answers the same `call` messages the host does. It is the cheapest way to
 * catch the failures that make a plugin look dead in the UI: a bundle that
 * throws on import, an `init` that never renders, a tool that returns nothing.
 *
 * Usage: node scripts/smoke-backend.mjs
 */
import { pathToFileURL } from 'node:url';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

let failures = 0;
function check(label, ok, detail = '') {
  console.log(`${ok ? '  ✓' : '  ✗'} ${label}${ok || !detail ? '' : ` — ${detail}`}`);
  if (!ok) failures++;
}

// ── a stand-in for the host ──
const store = {};
const notifications = [];
const sentToChat = [];
const badges = [];
/** Every message the backend posted, for asserting on the handshake itself. */
const hostSaw = [];
let hostListener = null;

const port = {
  postMessage(msg) {
    // A message the backend sends *to* the host arrives here.
    queueMicrotask(() => handleFromBackend(msg));
  },
  on(_event, listener) {
    hostListener = listener;
  },
};

function sendToBackend(msg, ports) {
  hostListener?.({ data: msg, ports });
}

function handleFromBackend(msg) {
  hostSaw.push(msg);
  switch (msg.type) {
    case 'ready':
      sendToBackend({ type: 'init', pluginId: 'com.pi.tasks', apiVersion: 2, dataDir: '/tmp/pi-tasks-smoke' });
      break;
    case 'log':
      if (msg.level === 'error') console.log(`  [backend error] ${msg.message}`);
      break;
    case 'call':
      respondToCall(msg);
      break;
    case 'tool-result':
      current?.resolve(msg);
      break;
    default:
      break;
  }
}

function respondToCall(msg) {
  const { id, method, params } = msg;
  let result;
  let error;
  try {
    switch (method) {
      case 'storage.get':
        result = store[params.key];
        break;
      case 'storage.set':
        store[params.key] = params.value;
        result = { ok: true };
        break;
      case 'notify.show':
        notifications.push(params);
        result = { ok: true };
        break;
      case 'chat.send':
        sentToChat.push(params.text);
        result = { ok: true };
        break;
      case 'panel.open':
        result = { ok: true };
        break;
      case 'panel.setStatus':
        badges.push(params);
        result = { ok: true };
        break;
      default:
        result = { ok: true };
    }
  } catch (err) {
    error = String(err);
  }
  sendToBackend({ type: 'call-result', id, result, error });
}

/**
 * Call a tool and wait for its result.
 *
 * `call` is the context main attaches: `{ sessionId, workspaceId }`. Omitting
 * it is exactly what a direct/test invocation looks like, and it must behave
 * the same as an agent call from a session the host could not place.
 */
let current = null;
let seq = 0;
function callTool(name, params, call) {
  return new Promise((resolve, reject) => {
    const id = 't' + ++seq;
    current = { resolve, reject };
    sendToBackend({ type: 'tool-call', id, name, params, ...(call ?? {}) });
    setTimeout(() => reject(new Error(`tool ${name} timed out`)), 5000);
  });
}

/** Ask the backend a panel request over the data-plane port. */
function uiRequest(method, params) {
  return new Promise((resolve, reject) => {
    const id = 'u' + ++seq;
    pendingUi.set(id, { resolve, reject });
    uiSend({ kind: 'request', id, method, params });
    setTimeout(() => reject(new Error(`ui request ${method} timed out`)), 5000);
  });
}

const pendingUi = new Map();
let uiSend = () => {};

// The backend only accepts a UI port once it has one; wire both ends together.
const { port1, port2 } = (() => {
  // A minimal entangled pair: postMessage on one side reaches the other.
  const a = { listeners: [], postMessage: (m) => queueMicrotask(() => b.listeners.forEach((l) => l({ data: m }))), on: (_e, l) => a.listeners.push(l), start() {} };
  const b = { listeners: [], postMessage: (m) => queueMicrotask(() => a.listeners.forEach((l) => l({ data: m }))), on: (_e, l) => b.listeners.push(l), start() {} };
  return { port1: a, port2: b };
})();

function attachUi() {
  uiSend = (payload) => port2.postMessage(payload);
  port2.on('message', (ev) => {
    const p = ev.data;
    if (p?.kind === 'response') {
      const entry = pendingUi.get(p.id);
      if (entry) {
        pendingUi.delete(p.id);
        p.error ? entry.reject(new Error(p.error)) : entry.resolve(p.result);
      }
    }
  });
  sendToBackend({ type: 'ui-port' }, [port1]);
}

// ── run ──

console.log('━━━ smoke: dist/main.mjs against a fake host\n');

// The SDK takes the host port at import time and throws without one, so the
// fake has to be in place *before* the module loads. This is the same shape the
// SDK's own smoke test uses — the backend has no `main()` to call any more.
process.parentPort = port;
await import(pathToFileURL(join(ROOT, 'dist/main.mjs')).href);

await new Promise((r) => setTimeout(r, 50));
check('the backend announced readiness on load', hostSaw.some((m) => m.type === 'ready'));

attachUi();
await new Promise((r) => setTimeout(r, 200));
check('the backend loaded its stored state on init', store.tasks !== undefined);

// ── tools ──

const add = await callTool('item_add', { title: '交周报', when: '2026-09-30 14:00' });
const addText = add.content?.[0]?.text ?? '';
check('item_add stored the item', Array.isArray(store.tasks?.items) && store.tasks.items.length === 1, addText);
check('item_add echoed the parsed time', /14:00/.test(addText), addText);
check('item_add returned a declarative card', add.card?.component === 'Card');

const vague = await callTool('item_add', { title: '随便', when: '看情况' }).catch((e) => ({ error: e.message }));
check('an unreadable time is refused, not stored as text', Boolean(vague.error), JSON.stringify(vague));

const rel = await callTool('item_add', { title: '后天的事', when: '后天下午3点' });
check('free-text 后天 resolves to a real instant', /15:00/.test(rel.content?.[0]?.text ?? ''), rel.content?.[0]?.text);

const recurring = await callTool('item_add', {
  title: '每日站会',
  when: '2026-09-28 09:00',
  repeat: 'daily',
  remindBefore: 15,
});
check('a repeat rule is stored as an RRULE body', store.tasks.items.at(-1).rrule === 'FREQ=DAILY');
check('remindBefore became a trigger', store.tasks.items.at(-1).triggers?.length === 1);
check('the repeat is described back', /每天/.test(recurring.content?.[0]?.text ?? ''));

const agentTask = await callTool('item_add', { title: '每日汇报', when: '2026-09-28 09:05', repeat: 'daily', onDue: '总结昨天的提交' });
check('onDue became an agent trigger', store.tasks.items.at(-1).triggers?.[0]?.action?.kind === 'agent');

const noTime = await callTool('item_add', { title: '读书', when: '' });
check('an item with no time is allowed', store.tasks.items.at(-1).start === undefined);
check('an undated item carries no triggers or repeat', store.tasks.items.at(-1).triggers.length === 0);
check(
  'item_add says the undated item went to the backlog',
  /未排期/.test(noTime.content?.[0]?.text ?? ''),
  noTime.content?.[0]?.text,
);

const backlog = await callTool('item_list', { range: 'undated' });
const backlogText = backlog.content?.[0]?.text ?? '';
check(
  'item_list range=undated lists the backlog and only the backlog',
  /读书/.test(backlogText) && !/交周报/.test(backlogText),
  backlogText,
);

const datedList = await callTool('item_list', { range: 'week' });
const datedText = datedList.content?.[0]?.text ?? '';
check('a dated listing points at the backlog', /另有 1 条未排期/.test(datedText), datedText);

const badRepeat = await callTool('item_add', { title: 'x', repeat: 'every other tuesday' }).catch((e) => ({ error: e.message }));
check('an unknown repeat is refused with guidance', /daily/.test(badRepeat.error ?? ''), badRepeat.error);

const list = await callTool('item_list', { range: 'all' });
check('item_list returns the items', /交周报/.test(list.content?.[0]?.text ?? ''));

const done = await callTool('item_update', { title: '交周报', done: true });
check('item_update marks done', store.tasks.items.find((i) => i.title === '交周报').completions.length === 1, done.content?.[0]?.text);

const removed = await callTool('item_remove', { title: '读书' });
check('item_remove deletes', !store.tasks.items.some((i) => i.title === '读书'), removed.content?.[0]?.text);

const missing = await callTool('item_remove', { title: '不存在的' }).catch((e) => ({ error: e.message }));
check('a missing item errors rather than silently doing nothing', /没找到/.test(missing.error ?? ''), missing.error);

// ── the panel interface ──

const state = await uiRequest('state.get');
check('state.get returns a view', Array.isArray(state?.items) && state.items.length > 0);
const row = state.items.find((i) => i.title === '每日站会');
check('the view carries a next firing time', Boolean(row?.nextFireAt), JSON.stringify(row));
check('the view describes the repeat', row?.repeatLabel === '每天', row?.repeatLabel);

// ── quick delete + undo (the panel path) ──

const undoVictim = store.tasks.items.find((i) => i.title === '交周报');
const removedSnap = await uiRequest('item.remove', { id: undoVictim.id });
check(
  'item.remove hands back a snapshot for undo',
  removedSnap?.item?.id === undoVictim.id,
  JSON.stringify(removedSnap),
);
check(
  'the snapshot carries the completion timestamps',
  Object.keys(removedSnap?.completedAt ?? {}).length > 0,
  JSON.stringify(removedSnap?.completedAt),
);
await uiRequest('item.restore', { item: removedSnap.item, completedAt: removedSnap.completedAt });
check('item.restore puts the item back', store.tasks.items.some((i) => i.id === undoVictim.id));
check(
  'item.restore keeps the completion timestamps',
  Object.keys(store.tasks.completedAt ?? {}).some((k) => k.startsWith(`${undoVictim.id}|`)),
);
check(
  'item.restore keeps the done state',
  store.tasks.items.find((i) => i.id === undoVictim.id)?.completions.length > 0,
);

const month = await uiRequest('month.get', { year: 2026, month: 8 });
check('month.get expands recurring items into days', Object.keys(month.byDay ?? {}).length > 0);

const week = await uiRequest('range.get', { from: '2026-09-27', to: '2026-10-03' });
check('range.get answers a week that straddles two months', Object.keys(week.byDay ?? {}).length > 0, JSON.stringify(week));
check(
  'range.get keeps each day under its own local date',
  Object.keys(week.byDay ?? {}).every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
  Object.keys(week.byDay ?? {}).join(','),
);
const badRange = await uiRequest('range.get', { from: '2026-10-03', to: '2026-09-27' }).catch((e) => ({ error: e.message }));
check('range.get refuses a range that runs backwards', Boolean(badRange.error));

await uiRequest('item.save', { title: '面板建的', start: '2026-10-01T10:00:00', allDay: false, triggers: [] });
check('item.save writes through the panel path', store.tasks.items.some((i) => i.title === '面板建的'));

const detailDriven = await uiRequest('item.save', {
  title: '按详情执行',
  note: '看 GitHub Trending 并总结今天的项目',
  start: '2026-10-01T11:00:00+08:00',
  allDay: false,
  triggers: [
    { id: 'tr-detail', offsetMinutes: 0, action: { kind: 'agent', prompt: '' }, enabled: true },
  ],
});
await uiRequest('item.run', { id: detailDriven.id, triggerId: 'tr-detail' });
const detailSent = sentToChat.at(-1) ?? '';
check(
  'an agent trigger with no prompt sends the task detail as the instruction',
  /【任务】按详情执行/.test(detailSent) &&
    /看 GitHub Trending/.test(detailSent) &&
    !/【要你做的事】/.test(detailSent),
  detailSent,
);
await uiRequest('item.remove', { id: detailDriven.id });

// ── notes through the panel interface ──

const note1 = await uiRequest('note.save', { day: '2026-10-03', text: '面板写的第一条' });
check(
  'note.save creates a note',
  Boolean(note1?.id) && (store.tasks.notes['2026-10-03'] ?? []).length === 1,
  JSON.stringify(note1),
);
const note2 = await uiRequest('note.save', { day: '2026-10-03', text: '面板写的第二条' });
check('note.save creates a second note on the same day', (store.tasks.notes['2026-10-03'] ?? []).length === 2);
await uiRequest('note.save', { id: note1.id, text: '改过的第一条' });
check(
  'note.save updates one note in place',
  store.tasks.notes['2026-10-03']?.find((n) => n.id === note1.id)?.text === '改过的第一条',
);
const removedNote = await uiRequest('note.remove', { id: note2.id });
check('note.remove hands back a snapshot for undo', removedNote?.note?.id === note2.id);
check('note.remove removes only that note', (store.tasks.notes['2026-10-03'] ?? []).length === 1);
await uiRequest('note.restore', { day: removedNote.day, note: removedNote.note });
check('note.restore puts it back', (store.tasks.notes['2026-10-03'] ?? []).some((n) => n.id === note2.id));

await uiRequest('note.save', { id: note1.id, day: '2026-10-04', text: '搬家的那条' });
check(
  'note.save can move a note to another day',
  (store.tasks.notes['2026-10-04'] ?? []).some((n) => n.id === note1.id) &&
    !(store.tasks.notes['2026-10-03'] ?? []).some((n) => n.id === note1.id),
  JSON.stringify(store.tasks.notes),
);

// ── the daily note (回顾) ──

const wrote = await callTool('day_write', { day: '2026-09-30', text: '今天写了第一句。' });
check('day_write stores the day note', /今天写了第一句/.test(wrote.content?.[0]?.text ?? ''));

const appended = await callTool('day_write', { day: '2026-09-30', text: '又补了一句。' });
const afterAppend = appended.content?.[0]?.text ?? '';
check(
  'a second write APPENDS rather than clobbering the user’s words',
  /今天写了第一句/.test(afterAppend) && /又补了一句/.test(afterAppend),
  afterAppend,
);

const replaced = await callTool('day_write', { day: '2026-09-30', text: '全部重写。', mode: 'replace' });
const afterReplace = replaced.content?.[0]?.text ?? '';
check('mode=replace is honoured when explicitly asked for', /全部重写/.test(afterReplace) && !/第一句/.test(afterReplace), afterReplace);

const separate = await callTool('day_write', { day: '2026-09-30', text: '另起一条。', mode: 'new' });
check(
  'mode=new starts a separate note on the same day',
  (store.tasks.notes['2026-09-30'] ?? []).length === 2,
  JSON.stringify(store.tasks.notes['2026-09-30']),
);
check('the separate note is reported back', /另起一条/.test(separate.content?.[0]?.text ?? ''));

const badDay = await callTool('day_write', { day: '下周三', text: 'x' }).catch((e) => ({ error: e.message }));
check('a malformed day is refused', /2026-09-30/.test(badDay.error ?? ''), badDay.error);

const emptyText = await callTool('day_write', { text: '   ' }).catch((e) => ({ error: e.message }));
check('an empty note is refused rather than silently clearing the day', Boolean(emptyText.error), JSON.stringify(emptyText));

// An undated to-do completed today must show up on the day it was finished.
const undated = await callTool('item_add', { title: '随手做完的小事' });
await callTool('item_update', { title: '随手做完的小事', done: true });

const today = await uiRequest('day.get', { day: new Date().toISOString().slice(0, 10) });
check(
  'an undated item completed today appears on today',
  today.done.some((e) => e.title === '随手做完的小事'),
  JSON.stringify(today.done),
);
check(
  'the day page also lists what is still open',
  Array.isArray(today.planned) && today.planned.length > 0,
  JSON.stringify(today.planned),
);

// Dating a finished undated to-do must move its done mark and timestamp to
// the dated occurrence instead of silently un-finishing it.
const finished = store.tasks.items.find((i) => i.title === '随手做完的小事');
await uiRequest('item.save', {
  id: finished.id,
  start: '2026-10-01T00:00:00',
  allDay: true,
  end: null,
});
const datedKey = new Date('2026-10-01T00:00:00').toISOString();
check(
  'dating a finished undated to-do keeps it done',
  store.tasks.items.find((i) => i.id === finished.id)?.completions.includes(datedKey),
  JSON.stringify(store.tasks.items.find((i) => i.id === finished.id)),
);
check(
  'its completion timestamp moves to the dated occurrence',
  typeof store.tasks.completedAt[`${finished.id}|${datedKey}`] === 'string' &&
    !(`${finished.id}|once` in store.tasks.completedAt),
  JSON.stringify(store.tasks.completedAt),
);
const reached = await uiRequest('day.get', { day: '2026-10-01' });
check(
  'the dated day page shows it done, not planned',
  reached.done.some((e) => e.title === '随手做完的小事') &&
    !reached.planned.some((e) => e.title === '随手做完的小事'),
  JSON.stringify(reached),
);

const read = await callTool('day_read', { day: '2026-09-30' });
check('day_read returns the note it was given', /全部重写/.test(read.content?.[0]?.text ?? ''));

// Markdown is storage, not presentation: the backend must round-trip it raw.
const markdown = '## 今天的重点\n\n- [ ] 写周报\n- [x] 修 bug\n\n**三件事**';
await callTool('day_write', { day: '2026-10-02', text: markdown });
check(
  'day_write stores Markdown verbatim',
  store.tasks.notes['2026-10-02']?.[0]?.text === markdown,
  JSON.stringify(store.tasks.notes['2026-10-02']),
);
const markdownRead = await callTool('day_read', { day: '2026-10-02' });
const markdownText = markdownRead.content?.[0]?.text ?? '';
check(
  'day_read returns Markdown unchanged',
  markdownText.includes('## 今天的重点') &&
    markdownText.includes('- [ ] 写周报') &&
    markdownText.includes('**三件事**'),
  markdownText,
);

const readRange = await callTool('day_read', { from: '2026-09-28', to: '2026-09-30' });
check('day_read accepts a range in one call', /2026-09-30/.test(readRange.content?.[0]?.text ?? ''));

const readBad = await callTool('day_read', { from: '2026-09-30', to: '2026-09-01' }).catch((e) => ({ error: e.message }));
check('a backwards range is refused', Boolean(readBad.error), JSON.stringify(readBad));

const readHuge = await callTool('day_read', { from: '2020-01-01', to: '2026-09-30' }).catch((e) => ({ error: e.message }));
check('an unbounded range is refused instead of dumping years of text', /90/.test(readHuge.error ?? ''), readHuge.error);

// ── immediate run from the edit sheet ──

const agentItem = store.tasks.items.find((i) => i.title === '每日汇报');
const immediate = await uiRequest('item.run', {
  id: agentItem.id,
  triggerId: agentItem.triggers[0].id,
});
check('item.run sends the saved agent prompt', sentToChat.includes('总结昨天的提交'), sentToChat);
check(
  'item.run records a manual run in the history',
  store.tasks.runs.some(
    (r) => r.itemId === agentItem.id && r.status === 'ok' && (r.detail ?? '').includes('手动立即执行'),
  ),
  store.tasks.runs,
);
check('item.run reports the delivery result', immediate?.ok === true && immediate?.status === 'ok', immediate);

const noAgent = await uiRequest('item.run', {
  id: store.tasks.items.find((i) => i.title === '交周报').id,
}).catch((e) => ({ error: e.message }));
check('item.run refuses an item with no agent action', Boolean(noAgent.error), noAgent);

// Markdown details are part of the message the agent receives, not just a
// field the UI stores.
await callTool('item_add', {
  title: '带详情的汇报',
  when: '2026-09-28 09:10',
  onDue: '按详情汇总',
  note: '## 子事项\n- [ ] 收集数据\n- [ ] 写完初稿',
});
const detailedItem = store.tasks.items.find((i) => i.title === '带详情的汇报');
const detailedRun = await uiRequest('item.run', {
  id: detailedItem.id,
  triggerId: detailedItem.triggers.find((t) => t.action.kind === 'agent').id,
});
const detailedMessage = sentToChat.at(-1) ?? '';
check(
  'item.run sends the Markdown details with the prompt',
  detailedMessage.includes('【详情】') &&
    detailedMessage.includes('- [ ] 收集数据') &&
    detailedMessage.includes('按详情汇总'),
  detailedMessage,
);
check('item.run with details reports ok', detailedRun?.ok === true, detailedRun);
await callTool('item_remove', { title: '带详情的汇报' });

// ── workspace attribution ──

const WS_A = '/tmp/smoke-A';
const WS_B = '/tmp/smoke-B';

await callTool('item_add', { title: 'A 项目的站会', when: '2026-10-01 09:00' }, { workspaceId: WS_A });
await callTool('item_add', { title: 'B 项目的站会', when: '2026-10-01 09:00' }, { workspaceId: WS_B });
await callTool('item_add', { title: '交房租', scope: 'global' }, { workspaceId: WS_A });

const storedA = store.tasks.items.find((i) => i.title === 'A 项目的站会');
const storedGlobal = store.tasks.items.find((i) => i.title === '交房租');
check('an item defaults to the calling conversation’s workspace', storedA?.workspaceId === WS_A, JSON.stringify(storedA));
check(
  'scope: global keeps it out of every project',
  Boolean(storedGlobal) && storedGlobal.workspaceId === undefined,
  JSON.stringify(storedGlobal),
);

const listA = await callTool('item_list', { range: 'all' }, { workspaceId: WS_A });
const listAText = listA.content?.[0]?.text ?? '';
check('item_list shows its own project and the global items', listAText.includes('A 项目的站会') && listAText.includes('交房租'));
check('item_list hides another project’s items', !listAText.includes('B 项目的站会'), listAText);

const listAll = await callTool('item_list', { range: 'all', scope: 'all' }, { workspaceId: WS_A });
check('scope: all sees every project', (listAll.content?.[0]?.text ?? '').includes('B 项目的站会'));

const updateForeign = await callTool(
  'item_update',
  { title: 'B 项目的站会', done: true },
  { workspaceId: WS_A },
).catch((e) => ({ error: e.message }));
check('editing another project’s item is refused by default', Boolean(updateForeign.error), JSON.stringify(updateForeign));

// A host that cannot place the session must not guess: the write lands global.
await callTool('item_add', { title: '没有工作区时记的事' });
const unplaced = store.tasks.items.find((i) => i.title === '没有工作区时记的事');
check('an unplaced call writes a global item, never a guessed project', unplaced?.workspaceId === undefined, JSON.stringify(unplaced));

// ── the persisted shape ──

check('lastTickAt is persisted for the next boot to reconcile from', typeof store.tasks.lastTickAt === 'string');
check('the storage shape is what the backend reads back', Array.isArray(store.tasks.items) && Array.isArray(store.tasks.runs));
check('notes persist alongside the items', typeof store.tasks.notes === 'object' && Boolean(store.tasks.notes['2026-09-30']));
check('completion timestamps persist', typeof store.tasks.completedAt === 'object');

console.log(`\n${failures === 0 ? '✓ all checks passed' : `✗ ${failures} check(s) failed`}`);
process.exit(failures ? 1 : 0);
