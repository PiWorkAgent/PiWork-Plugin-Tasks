/**
 * 「查找」: browse one category, or search everything.
 *
 * One level of filtering at a time:
 * - empty query → browse: tabs 待办 / 任务 / 笔记 / 运行, each a single list of
 *   that kind of thing (todos with an inline ✓, scheduled agent tasks with
 *   their last-run dot, notes by day, run history with the missed firings that
 *   need a decision).
 * - non-empty query → global search: the tabs hide and results are grouped by
 *   kind (任务 / 待办 / 笔记 / 运行) across the whole planner.
 *
 * Delete and multi-select work on whatever rows the current view lists; run
 * history is not deletable (it has 补跑 / 忽略 / 清空 instead).
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DayNote, RunRecord } from '../../core/types.js';
import type { ViewItem, Views } from '../../core/view.js';
import { addDays, dayKey, dayStart, formatDay, formatTime, formatWhen, weekdayLabel, workspaceLabel } from '../../core/time.js';
import { stripMarkdown } from '../../core/markdown.js';
import { CheckSquareIcon, Chevron, CloseIcon, PauseIcon, PlayIcon, SearchIcon } from './icons.js';

/** One search hit that can be deleted: a task/todo item or a daily note. */
export type FindDeleteTarget =
  | { kind: 'item'; item: ViewItem }
  | { kind: 'note'; day: string; note: DayNote };

type BrowseTab = 'all' | 'task' | 'todo' | 'note' | 'run';

const BROWSE_TABS: Array<{ id: BrowseTab; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'task', label: '任务' },
  { id: 'todo', label: '待办' },
  { id: 'note', label: '笔记' },
  { id: 'run', label: '运行记录' },
];

const itemHitKey = (item: ViewItem): string => `item|${item.id}`;
const noteHitKey = (hit: { day: string; note: DayNote }): string => `note|${hit.day}|${hit.note.id}`;

const STATUS_LABEL: Record<RunRecord['status'], string> = {
  ok: '已完成',
  missed: '错过',
  undelivered: '没送到',
  failed: '出错',
};

const ACTION_LABEL: Record<RunRecord['action'], string> = {
  notify: '通知',
  agent: 'agent',
};

const isTaskItem = (item: ViewItem): boolean => Boolean(item.start && !item.allDay);
const isRerunnable = (run: RunRecord): boolean =>
  run.status === 'missed' || run.status === 'undelivered';

/** Group entries into day buckets, newest day first, newest entry first. */
function groupByDay<T>(
  entries: T[],
  dayOf: (entry: T) => string,
  atOf: (entry: T) => string,
): Array<[string, T[]]> {
  const map = new Map<string, T[]>();
  for (const entry of entries) {
    const day = dayOf(entry);
    const list = map.get(day);
    if (list) list.push(entry);
    else map.set(day, [entry]);
  }
  return [...map.entries()]
    .map(([day, list]) => {
      const sorted = [...list].sort((a, b) => (atOf(a) < atOf(b) ? 1 : atOf(a) > atOf(b) ? -1 : 0));
      return [day, sorted] as [string, T[]];
    })
    .sort((a, b) => (a[0] < b[0] ? 1 : a[0] > b[0] ? -1 : 0));
}

export function FindSheet({
  view,
  currentWorkspaceId,
  onClose,
  onOpenItem,
  onOpenNote,
  onToggleItem,
  onPauseItem,
  onRerun,
  onDismiss,
  onClearRuns,
  onDeleteItem,
  onDeleteNote,
  onDeleteMany,
  onIgnoreAll,
}: {
  view: Views;
  currentWorkspaceId: string | null;
  onClose: () => void;
  onOpenItem: (item: ViewItem) => void;
  onOpenNote: (day: string, noteId: string) => void;
  /** Inline ✓ in the todo list. */
  onToggleItem: (item: ViewItem) => void;
  /** Pause / resume a scheduled task. */
  onPauseItem: (item: ViewItem, paused: boolean) => void;
  onRerun: (key: string) => void;
  onDismiss: (key: string) => void;
  onClearRuns: () => void;
  /** Quick delete on one row (undo lives in the panel). */
  onDeleteItem: (item: ViewItem) => void;
  onDeleteNote: (day: string, noteId: string) => void;
  /** Delete a multi-selection in one go, with a single undo step. */
  onDeleteMany: (targets: FindDeleteTarget[]) => Promise<void> | void;
  /** One-click 全部忽略 for the missed firings in 「需要你决定」. */
  onIgnoreAll: () => void;
}) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<BrowseTab>('all');
  const [showDone, setShowDone] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [deleting, setDeleting] = useState(false);
  const resultsRef = useRef<HTMLDivElement>(null);
  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;
  const now = new Date(view.now);

  // A new query or tab is a new list; a selection made for the old one must
  // not keep pointing at rows the user can no longer see, and the list starts
  // at the top again.
  useEffect(() => {
    setSelected(new Set());
    setSelectMode(false);
    if (resultsRef.current) resultsRef.current.scrollTop = 0;
  }, [query, tab]);

  // ── global search (query non-empty) ──
  const itemHits = useMemo(() => {
    if (!needle) return [];
    const hits = view.items.filter(
      (i) =>
        i.title.toLowerCase().includes(needle) ||
        stripMarkdown(i.note ?? '').toLowerCase().includes(needle) ||
        i.repeatLabel.toLowerCase().includes(needle),
    );
    hits.sort((a, b) => {
      const aTitle = a.title.toLowerCase().includes(needle) ? 0 : 1;
      const bTitle = b.title.toLowerCase().includes(needle) ? 0 : 1;
      if (aTitle !== bTitle) return aTitle - bTitle;
      return (b.start ?? '').localeCompare(a.start ?? '');
    });
    return hits.slice(0, 50);
  }, [view.items, needle]);

  const taskHits = itemHits.filter(isTaskItem);
  const todoHits = itemHits.filter((i) => !isTaskItem(i));

  const noteHits = useMemo(() => {
    if (!needle) return [];
    const hits: Array<{ day: string; note: DayNote }> = [];
    for (const [day, list] of Object.entries(view.notes)) {
      const date = dayStart(day);
      const dateText = `${day} ${formatDay(date)} ${weekdayLabel(date)}`.toLowerCase();
      const matchDate = dateText.includes(needle);
      for (const note of list) {
        const plain = stripMarkdown(note.text);
        if (!plain) continue;
        if (matchDate || plain.toLowerCase().includes(needle)) hits.push({ day, note });
      }
    }
    hits.sort((a, b) => {
      if (a.day !== b.day) return a.day < b.day ? 1 : -1;
      return a.note.createdAt < b.note.createdAt ? 1 : -1;
    });
    return hits.slice(0, 50);
  }, [view.notes, needle]);

  const runHits = useMemo(() => {
    if (!needle) return [];
    return view.runs
      .filter((run) => {
        const dateText = `${formatDay(dayStart(dayKey(new Date(run.dueAt))))} ${run.dueAt.slice(0, 10)}`.toLowerCase();
        return (
          run.itemTitle.toLowerCase().includes(needle) ||
          STATUS_LABEL[run.status].includes(needle) ||
          ACTION_LABEL[run.action].includes(needle) ||
          (run.detail ?? '').toLowerCase().includes(needle) ||
          dateText.includes(needle)
        );
      })
      .slice(0, 50);
  }, [view.runs, needle]);

  // ── browse lists (query empty) ──
  const openTodos = useMemo(
    () =>
      view.items
        .filter((i) => !isTaskItem(i) && !i.done)
        .sort((a, b) => (a.start ?? '9999').localeCompare(b.start ?? '9999') || a.title.localeCompare(b.title)),
    [view.items],
  );
  const doneTodos = useMemo(
    () =>
      view.items
        .filter((i) => !isTaskItem(i) && i.done)
        .sort((a, b) => a.title.localeCompare(b.title)),
    [view.items],
  );
  const taskList = useMemo(
    () =>
      view.items
        .filter(isTaskItem)
        .sort((a, b) =>
          (a.nextFireAt ?? a.start ?? '').localeCompare(b.nextFireAt ?? b.start ?? ''),
        ),
    [view.items],
  );
  const noteList = useMemo(() => {
    const hits: Array<{ day: string; note: DayNote }> = [];
    for (const [day, list] of Object.entries(view.notes)) {
      for (const note of list) {
        if (stripMarkdown(note.text)) hits.push({ day, note });
      }
    }
    return hits;
  }, [view.notes]);
  const noteGroups = useMemo(
    () => groupByDay(noteList, (hit) => hit.day, (hit) => hit.note.createdAt),
    [noteList],
  );
  const missedKeys = useMemo(() => new Set(view.missed.map((r) => r.key)), [view.missed]);
  const runHistory = useMemo(
    () => view.runs.filter((run) => !missedKeys.has(run.key)),
    [view.runs, missedKeys],
  );
  const runGroups = useMemo(
    () =>
      groupByDay(
        runHistory,
        (run) => dayKey(new Date(run.firedAt ?? run.dueAt)),
        (run) => run.firedAt ?? run.dueAt,
      ),
    [runHistory],
  );

  // ── everything the current view lists that can be deleted ──
  const deletable: Array<{ key: string; target: FindDeleteTarget }> = [];
  const addItem = (item: ViewItem): void => {
    deletable.push({ key: itemHitKey(item), target: { kind: 'item', item } });
  };
  const addNote = (hit: { day: string; note: DayNote }): void => {
    deletable.push({ key: noteHitKey(hit), target: { kind: 'note', day: hit.day, note: hit.note } });
  };
  if (searching) {
    taskHits.forEach(addItem);
    todoHits.forEach(addItem);
    noteHits.forEach(addNote);
  } else if (tab === 'all') {
    openTodos.forEach(addItem);
    if (showDone) doneTodos.forEach(addItem);
    taskList.forEach(addItem);
    noteList.forEach(addNote);
  } else if (tab === 'todo') {
    openTodos.forEach(addItem);
    if (showDone) doneTodos.forEach(addItem);
  } else if (tab === 'task') {
    taskList.forEach(addItem);
  } else if (tab === 'note') {
    noteList.forEach(addNote);
  }
  const selectedVisible = deletable.filter((entry) => selected.has(entry.key));

  const toggleSelected = (key: string): void => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const selectAll = (): void => {
    setSelected(new Set(deletable.map((entry) => entry.key)));
  };

  const deleteSelected = async (): Promise<void> => {
    if (selectedVisible.length === 0 || deleting) return;
    // A list can show two entries for the same underlying item/note; one
    // delete per target is enough.
    const targets: FindDeleteTarget[] = [];
    const seen = new Set<string>();
    for (const entry of selectedVisible) {
      const target = entry.target;
      const id = target.kind === 'item' ? `item|${target.item.id}` : `note|${target.note.id}`;
      if (seen.has(id)) continue;
      seen.add(id);
      targets.push(target);
    }
    setDeleting(true);
    try {
      await onDeleteMany(targets);
      setSelected(new Set());
      setSelectMode(false);
    } finally {
      setDeleting(false);
    }
  };

  const selectBar =
    deletable.length > 0 ? (
      <div className="find-select-bar">
        {selectMode ? (
          <>
            <span className="find-selected-count">{selectedVisible.length}项</span>
            <button type="button" className="btn tiny" onClick={selectAll}>
              全选
            </button>
            <button
              type="button"
              className="btn tiny danger"
              disabled={selectedVisible.length === 0 || deleting}
              title={`删除所选（${selectedVisible.length}）`}
              onClick={() => void deleteSelected()}
            >
              {deleting ? '删除中…' : '删除'}
            </button>
            <button
              type="button"
              className="btn tiny"
              onClick={() => {
                setSelected(new Set());
                setSelectMode(false);
              }}
            >
              完成
            </button>
          </>
        ) : (
          <button type="button" className="find-select-toggle" onClick={() => setSelectMode(true)}>
            <CheckSquareIcon size={14} />
            多选
          </button>
        )}
      </div>
    ) : null;

  const searchEmpty =
    searching &&
    taskHits.length === 0 &&
    todoHits.length === 0 &&
    noteHits.length === 0 &&
    runHits.length === 0;
  const searchCount = taskHits.length + todoHits.length + noteHits.length + runHits.length;

  const attentionBlock =
    view.missed.length > 0 ? (
      <div className="find-attention">
        <div className="find-attention-hd">
          <span className="find-sec-hd">需要你决定 · {view.missed.length}</span>
          <span className="grow" />
          <button
            type="button"
            className="btn tiny"
            onClick={onIgnoreAll}
            title="忽略全部错过记录，不再提醒补跑"
          >
            全部忽略
          </button>
        </div>
        {view.missed.map((run) => (
          <RunRow
            key={run.key}
            run={run}
            now={now}
            onOpen={itemLookup(view, run, onOpenItem)}
            onRerun={() => onRerun(run.key)}
            onDismiss={() => onDismiss(run.key)}
          />
        ))}
      </div>
    ) : null;

  const todoRows = (items: ViewItem[]) =>
    items.map((item) => (
      <TodoRow
        key={item.id}
        item={item}
        currentWorkspaceId={currentWorkspaceId}
        selected={selected.has(itemHitKey(item))}
        selectMode={selectMode}
        onOpen={() => onOpenItem(item)}
        onToggleComplete={() => onToggleItem(item)}
        onToggleSelect={() => toggleSelected(itemHitKey(item))}
        onDelete={() => onDeleteItem(item)}
      />
    ));

  const todoBlock =
    openTodos.length > 0 || doneTodos.length > 0 ? (
      <>
        {openTodos.length > 0 && (
          <div className="search-sec">
            <div className="search-sec-hd">未完成 {openTodos.length}</div>
            {todoRows(openTodos)}
          </div>
        )}
        {doneTodos.length > 0 && (
          <div className="search-sec">
            <button
              type="button"
              className="find-group-toggle"
              aria-expanded={showDone}
              onClick={() => setShowDone((v) => !v)}
            >
              <Chevron dir={showDone ? 'down' : 'right'} />
              已完成 {doneTodos.length}
            </button>
            {showDone && todoRows(doneTodos)}
          </div>
        )}
      </>
    ) : (
      <div className="search-hint">还没有待办</div>
    );

  const taskBlock =
    taskList.length > 0 ? (
      <div className="search-sec">
        <div className="search-sec-hd">定时任务 {taskList.length}</div>
        {taskList.map((item) => (
          <ItemHit
            key={item.id}
            item={item}
            needle=""
            currentWorkspaceId={currentWorkspaceId}
            selected={selected.has(itemHitKey(item))}
            selectMode={selectMode}
            paused={item.paused}
            onTogglePaused={() => onPauseItem(item, !item.paused)}
            onOpen={() => onOpenItem(item)}
            onToggleSelect={() => toggleSelected(itemHitKey(item))}
            onDelete={() => onDeleteItem(item)}
          />
        ))}
      </div>
    ) : (
      <div className="search-hint">还没有定时任务</div>
    );

  const noteBlock =
    noteList.length > 0 ? (
      <div className="search-sec">
        <div className="search-sec-hd">笔记 {noteList.length}</div>
        {noteGroups.map(([day, hits]) => (
          <div key={day} className="find-day">
            <div className="find-day-hd">{dayLabel(day, now)}</div>
            {hits.map((hit) => (
              <NoteHit
                key={`${hit.day}|${hit.note.id}`}
                hit={hit}
                needle=""
                currentWorkspaceId={currentWorkspaceId}
                selected={selected.has(noteHitKey(hit))}
                selectMode={selectMode}
                onOpen={() => onOpenNote(hit.day, hit.note.id)}
                onToggleSelect={() => toggleSelected(noteHitKey(hit))}
                onDelete={() => onDeleteNote(hit.day, hit.note.id)}
              />
            ))}
          </div>
        ))}
      </div>
    ) : (
      <div className="search-hint">还没有笔记</div>
    );

  const runHistoryBlock =
    runGroups.length > 0 ? (
      <div className="search-sec">
        <div className="find-sec-hd">运行记录</div>
        {runGroups.map(([day, runs]) => (
          <div key={day} className="find-day">
            <div className="find-day-hd">{dayLabel(day, now)}</div>
            {runs.map((run) => (
              <RunRow
                key={run.key}
                run={run}
                now={now}
                onOpen={itemLookup(view, run, onOpenItem)}
                onRerun={isRerunnable(run) ? () => onRerun(run.key) : undefined}
                onDismiss={isRerunnable(run) ? () => onDismiss(run.key) : undefined}
              />
            ))}
          </div>
        ))}
      </div>
    ) : null;

  const allEmpty =
    openTodos.length === 0 &&
    doneTodos.length === 0 &&
    taskList.length === 0 &&
    noteList.length === 0 &&
    runGroups.length === 0 &&
    view.missed.length === 0;

  return (
    <div className="mask" onClick={onClose}>
      <div
        className="sheet find-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="查找"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
        }}
      >
        <div className="sheet-hd">
          <span className="sheet-title">查找</span>
          <span className="grow" />
          <button className="icon-btn" onClick={onClose} aria-label="关闭" title="关闭">
            <CloseIcon />
          </button>
        </div>

        <div className="search-box">
          <SearchIcon />
          <input
            autoFocus
            value={query}
            placeholder="搜索任务、待办、笔记、运行记录…"
            aria-label="搜索"
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button className="icon-btn" onClick={() => setQuery('')} aria-label="清空" title="清空">
              <CloseIcon size={14} />
            </button>
          )}
        </div>

        {searching ? (
          <div className="find-filters">
            <span className="find-count">搜索结果 {searchCount}</span>
            {selectBar}
          </div>
        ) : (
          <div className="find-filters">
            <div className="find-filter-group" role="tablist" aria-label="查看类型">
              {BROWSE_TABS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === item.id}
                  className="find-filter"
                  data-on={tab === item.id}
                  onClick={() => setTab(item.id)}
                >
                  {item.label}
                  {item.id === 'run' && view.missed.length > 0 && (
                    <span className="find-tab-badge">{view.missed.length}</span>
                  )}
                </button>
              ))}
            </div>
            {selectBar}
          </div>
        )}

        <div className="find-results" ref={resultsRef}>
          {searching ? (
            searchEmpty ? (
              <div className="search-hint">没有找到「{query.trim()}」</div>
            ) : (
              <>
                {taskHits.length > 0 && (
                  <div className="search-sec">
                    <div className="search-sec-hd">任务 {taskHits.length}</div>
                    {taskHits.map((item) => (
                      <ItemHit
                        key={item.id}
                        item={item}
                                    needle={needle}
                        currentWorkspaceId={currentWorkspaceId}
                        selected={selected.has(itemHitKey(item))}
                        selectMode={selectMode}
                        paused={item.paused}
                        onTogglePaused={() => onPauseItem(item, !item.paused)}
                        onOpen={() => onOpenItem(item)}
                        onToggleSelect={() => toggleSelected(itemHitKey(item))}
                        onDelete={() => onDeleteItem(item)}
                      />
                    ))}
                  </div>
                )}
                {todoHits.length > 0 && (
                  <div className="search-sec">
                    <div className="search-sec-hd">待办 {todoHits.length}</div>
                    {todoHits.map((item) => (
                      <ItemHit
                        key={item.id}
                        item={item}
                        needle={needle}
                        currentWorkspaceId={currentWorkspaceId}
                        selected={selected.has(itemHitKey(item))}
                        selectMode={selectMode}
                        onOpen={() => onOpenItem(item)}
                        onToggleSelect={() => toggleSelected(itemHitKey(item))}
                        onDelete={() => onDeleteItem(item)}
                      />
                    ))}
                  </div>
                )}
                {noteHits.length > 0 && (
                  <div className="search-sec">
                    <div className="search-sec-hd">笔记 {noteHits.length}</div>
                    {noteHits.map((hit) => (
                      <NoteHit
                        key={`${hit.day}|${hit.note.id}`}
                        hit={hit}
                        needle={needle}
                        currentWorkspaceId={currentWorkspaceId}
                        selected={selected.has(noteHitKey(hit))}
                        selectMode={selectMode}
                        onOpen={() => onOpenNote(hit.day, hit.note.id)}
                        onToggleSelect={() => toggleSelected(noteHitKey(hit))}
                        onDelete={() => onDeleteNote(hit.day, hit.note.id)}
                      />
                    ))}
                  </div>
                )}
                {runHits.length > 0 && (
                  <div className="search-sec">
                    <div className="search-sec-hd">运行记录 {runHits.length}</div>
                    {runHits.map((run) => (
                      <RunRow
                        key={run.key}
                        run={run}
                        now={now}
                        onOpen={itemLookup(view, run, onOpenItem)}
                        onRerun={isRerunnable(run) ? () => onRerun(run.key) : undefined}
                        onDismiss={isRerunnable(run) ? () => onDismiss(run.key) : undefined}
                      />
                    ))}
                  </div>
                )}
              </>
            )
          ) : tab === 'all' ? (
            allEmpty ? (
              <div className="search-hint">还没有任何内容</div>
            ) : (
              <>
                {attentionBlock}
                {openTodos.length > 0 || doneTodos.length > 0 ? todoBlock : null}
                {taskList.length > 0 ? taskBlock : null}
                {noteList.length > 0 ? noteBlock : null}
                {runHistoryBlock}
              </>
            )
          ) : tab === 'todo' ? (
            todoBlock
          ) : tab === 'task' ? (
            taskBlock
          ) : tab === 'note' ? (
            noteBlock
          ) : (
            <>
              {attentionBlock}
              {runHistoryBlock ??
                (view.missed.length === 0 && <div className="search-hint">还没有任务运行记录</div>)}
              {view.runs.length > 0 && (
                <button className="find-clear" onClick={onClearRuns}>
                  清空任务运行记录
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function itemLookup(
  view: Views,
  run: RunRecord,
  onOpenItem: (item: ViewItem) => void,
): (() => void) | undefined {
  const item = view.items.find((i) => i.id === run.itemId);
  return item ? () => onOpenItem(item) : undefined;
}

function TodoRow({
  item,
  currentWorkspaceId,
  selected,
  selectMode,
  onOpen,
  onToggleComplete,
  onToggleSelect,
  onDelete,
}: {
  item: ViewItem;
  currentWorkspaceId: string | null;
  selected: boolean;
  selectMode: boolean;
  onOpen: () => void;
  onToggleComplete: () => void;
  onToggleSelect: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="find-row todo-row" data-selected={selectMode && selected}>
      {selectMode ? (
        <span className="search-check find-check" data-on={selected} aria-hidden="true">
          {selected ? '✓' : ''}
        </span>
      ) : (
        <button
          type="button"
          className="tick"
          data-done={item.done}
          onClick={onToggleComplete}
          title={item.done ? '标记为未完成' : '标记完成'}
          aria-label={item.done ? `把「${item.title}」标记为未完成` : `把「${item.title}」标记完成`}
        >
          ✓
        </button>
      )}
      <button
        type="button"
        className="find-main"
        onClick={selectMode ? onToggleSelect : onOpen}
      >
        <span className="find-title" data-done={item.done}>
          {item.title}
        </span>
        <span className="find-meta">
          {item.whenLabel}
          {item.rrule ? ` · ↻ ${item.repeatLabel}` : ''}
          {item.workspaceId && item.workspaceId !== currentWorkspaceId
            ? ` · ${workspaceLabel(item.workspaceId)}`
            : ''}
        </span>
      </button>
      {!selectMode && (
        <button
          type="button"
          className="row-del"
          title="删除"
          aria-label={`删除「${item.title}」`}
          onClick={onDelete}
        >
          ×
        </button>
      )}
    </div>
  );
}

function ItemHit({
  item,
  needle,
  currentWorkspaceId,
  selected,
  selectMode,
  paused,
  onTogglePaused,
  onOpen,
  onToggleSelect,
  onDelete,
}: {
  item: ViewItem;
  needle: string;
  currentWorkspaceId: string | null;
  selected: boolean;
  selectMode: boolean;
  paused?: boolean;
  onTogglePaused?: () => void;
  onOpen: () => void;
  onToggleSelect: () => void;
  onDelete: () => void;
}) {
  return (
    <div className={onTogglePaused ? 'search-row-wrap has-actions' : 'search-row-wrap'}>
      <button
        type="button"
        className="search-row"
        data-selected={selectMode && selected}
        onClick={selectMode ? onToggleSelect : onOpen}
      >
        {selectMode && (
          <span className="search-check" data-on={selected} aria-hidden="true">
            {selected ? '✓' : ''}
          </span>
        )}
        <span className="search-main">
          <span className="search-title" data-done={item.done}>
            {item.title}
          </span>
          <span className="search-meta">
            {paused ? '已暂停 · ' : ''}
            {item.whenLabel}
            {item.rrule ? ` · ↻ ${item.repeatLabel}` : ''}
            {item.workspaceId && item.workspaceId !== currentWorkspaceId
              ? ` · ${workspaceLabel(item.workspaceId)}`
              : ''}
          </span>
          {item.note && (
            <span className="search-snippet">{snippet(stripMarkdown(item.note), needle)}</span>
          )}
        </span>
      </button>
      {!selectMode && onTogglePaused && (
        <button
          type="button"
          className="row-pause"
          title={paused ? '恢复任务' : '暂停任务'}
          aria-label={paused ? `恢复「${item.title}」` : `暂停「${item.title}」`}
          onClick={(event) => {
            event.stopPropagation();
            onTogglePaused();
          }}
        >
          {paused ? <PlayIcon size={12} /> : <PauseIcon size={12} />}
        </button>
      )}
      {!selectMode && (
        <button
          type="button"
          className="row-del search-del"
          title="删除"
          aria-label={`删除「${item.title}」`}
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}

function NoteHit({
  hit,
  needle,
  currentWorkspaceId,
  selected,
  selectMode,
  onOpen,
  onToggleSelect,
  onDelete,
}: {
  hit: { day: string; note: DayNote };
  needle: string;
  currentWorkspaceId: string | null;
  selected: boolean;
  selectMode: boolean;
  onOpen: () => void;
  onToggleSelect: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="search-row-wrap">
      <button
        type="button"
        className="search-row"
        data-selected={selectMode && selected}
        onClick={selectMode ? onToggleSelect : onOpen}
      >
        {selectMode && (
          <span className="search-check" data-on={selected} aria-hidden="true">
            {selected ? '✓' : ''}
          </span>
        )}
        <span className="search-main">
          <span className="search-title">
            {formatDay(dayStart(hit.day))} {weekdayLabel(dayStart(hit.day))} ·{' '}
            {formatTime(new Date(hit.note.createdAt))}
          </span>
          <span className="search-snippet">{snippet(stripMarkdown(hit.note.text), needle)}</span>
        </span>
        {(hit.note.workspaceId ?? '') !== (currentWorkspaceId ?? '') && (
          <span className="search-scope">
            {hit.note.workspaceId ? workspaceLabel(hit.note.workspaceId) : '全局'}
          </span>
        )}
      </button>
      {!selectMode && (
        <button
          type="button"
          className="row-del search-del"
          title="删除"
          aria-label="删除这条笔记"
          onClick={(event) => {
            event.stopPropagation();
            onDelete();
          }}
        >
          ×
        </button>
      )}
    </div>
  );
}

function RunRow({
  run,
  now,
  onOpen,
  onRerun,
  onDismiss,
}: {
  run: RunRecord;
  now: Date;
  onOpen?: () => void;
  onRerun?: () => void;
  onDismiss?: () => void;
}) {
  const when = run.firedAt
    ? `${formatWhen(new Date(run.firedAt), now)} 执行`
    : `本该 ${formatWhen(new Date(run.dueAt), now)}`;
  const body = (
    <>
      <span className="find-title">{run.itemTitle}</span>
      <span className="find-meta">
        {STATUS_LABEL[run.status]} · {ACTION_LABEL[run.action]} · {when}
        {run.detail ? ` · ${run.detail}` : ''}
      </span>
    </>
  );
  return (
    <div className="find-row">
      <span className={`st ${run.status}`} aria-hidden="true" />
      {onOpen ? (
        <button className="find-main" onClick={onOpen}>
          {body}
        </button>
      ) : (
        <span className="find-main">{body}</span>
      )}
      {onRerun && (
        <button className="btn tiny" onClick={onRerun}>
          补跑
        </button>
      )}
      {onDismiss && (
        <button className="btn tiny" onClick={onDismiss} title="忽略这条记录，不再补跑">
          忽略
        </button>
      )}
    </div>
  );
}

function dayLabel(day: string, now: Date): string {
  const today = dayKey(now);
  if (day === today) return '今天';
  if (day === dayKey(addDays(dayStart(today), -1))) return '昨天';
  return `${formatDay(dayStart(day))} ${weekdayLabel(dayStart(day))}`;
}

/** A short window around the match, so the result explains why it matched. */
function snippet(text: string, needle: string): string {
  const flat = text.replace(/\s+/g, ' ');
  const at = needle ? flat.toLowerCase().indexOf(needle) : -1;
  if (at < 0) return flat.slice(0, 80);
  const start = Math.max(0, at - 22);
  const end = Math.min(flat.length, at + needle.length + 52);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end)}${end < flat.length ? '…' : ''}`;
}
