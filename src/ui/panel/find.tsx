/**
 * 「查找」: one surface for finding things and for seeing what just happened.
 *
 * Search and the task run log answer different questions — “where is it?” and
 * “did it run?” — so they are not the same list. They do share one entry point:
 * with an empty query this is a recent-activity feed (runs, completions, note
 * updates, missed firings pinned at the top); typing turns it into search.
 * The 运行 filter is the old run log, with 补跑 kept where it belongs.
 */
import { useMemo, useState } from 'react';
import type { ActivityEntry } from '../../core/activity.js';
import type { DayNote, RunRecord } from '../../core/types.js';
import type { ViewItem, Views } from '../../core/view.js';
import { addDays, dayKey, dayStart, formatDay, formatTime, formatWhen, weekdayLabel, workspaceLabel } from '../../core/time.js';
import { stripMarkdown } from '../../core/markdown.js';
import { CheckIcon, CloseIcon, NoteIcon, SearchIcon } from './icons.js';

type Filter = 'all' | 'task' | 'todo' | 'note' | 'run';

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'task', label: '任务' },
  { id: 'todo', label: '待办' },
  { id: 'note', label: '笔记' },
  { id: 'run', label: '运行' },
];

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

function activityMatches(entry: ActivityEntry, filter: Filter): boolean {
  if (filter === 'all') return true;
  if (entry.kind === 'run') return filter === 'run' || filter === 'task';
  if (entry.kind === 'completed') {
    return filter === (entry.hasTime && !entry.allDay ? 'task' : 'todo');
  }
  return filter === 'note';
}

export function FindSheet({
  view,
  currentWorkspaceId,
  onClose,
  onOpenItem,
  onOpenNote,
  onRerun,
  onDismiss,
  onClearRuns,
}: {
  view: Views;
  currentWorkspaceId: string | null;
  onClose: () => void;
  onOpenItem: (item: ViewItem) => void;
  onOpenNote: (day: string, noteId: string) => void;
  onRerun: (key: string) => void;
  onDismiss: (key: string) => void;
  onClearRuns: () => void;
}) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const needle = query.trim().toLowerCase();
  const searching = needle.length > 0;
  const now = new Date(view.now);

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

  const missedKeys = useMemo(() => new Set(view.missed.map((r) => r.key)), [view.missed]);

  const feed = useMemo(
    () =>
      view.activity.filter((entry) => {
        if (!activityMatches(entry, filter)) return false;
        return entry.kind !== 'run' || !missedKeys.has(entry.run.key);
      }),
    [view.activity, filter, missedKeys],
  );

  const groups = useMemo(() => {
    const map = new Map<string, ActivityEntry[]>();
    for (const entry of feed) {
      const day = dayKey(new Date(entry.at));
      const list = map.get(day);
      if (list) list.push(entry);
      else map.set(day, [entry]);
    }
    return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
  }, [feed]);

  const showMissed = !searching && view.missed.length > 0 && (filter === 'all' || filter === 'task' || filter === 'run');
  const showTasks = filter === 'all' || filter === 'task';
  const showTodos = filter === 'all' || filter === 'todo';
  const showNotes = filter === 'all' || filter === 'note';
  const showRuns = filter === 'all' || filter === 'run';

  const searchEmpty =
    searching &&
    (!showTasks || taskHits.length === 0) &&
    (!showTodos || todoHits.length === 0) &&
    (!showNotes || noteHits.length === 0) &&
    (!showRuns || runHits.length === 0);

  const feedEmpty = !searching && feed.length === 0 && !showMissed;
  const emptyHint =
    filter === 'run'
      ? '还没有任务运行记录'
      : filter === 'note'
        ? '还没有笔记更新'
        : filter === 'todo'
          ? '还没有待办完成'
          : filter === 'task'
            ? '还没有任务动态'
            : '还没有动态。任务运行、待办完成和笔记更新会出现在这里。';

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
            placeholder="搜索任务、待办、笔记…"
            aria-label="搜索"
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button className="icon-btn" onClick={() => setQuery('')} aria-label="清空" title="清空">
              <CloseIcon size={14} />
            </button>
          )}
        </div>

        <div className="find-filters" role="group" aria-label="筛选">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              className="find-filter"
              data-on={filter === f.id}
              aria-pressed={filter === f.id}
              onClick={() => setFilter(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="find-results">
          {searching ? (
            searchEmpty ? (
              <div className="search-hint">没有找到「{query.trim()}」</div>
            ) : (
              <>
                {showTasks && taskHits.length > 0 && (
                  <div className="search-sec">
                    <div className="search-sec-hd">任务 {taskHits.length}</div>
                    {taskHits.map((item) => (
                      <ItemHit
                        key={item.id}
                        item={item}
                        kind="task"
                        needle={needle}
                        currentWorkspaceId={currentWorkspaceId}
                        onOpen={() => onOpenItem(item)}
                      />
                    ))}
                  </div>
                )}
                {showTodos && todoHits.length > 0 && (
                  <div className="search-sec">
                    <div className="search-sec-hd">待办 {todoHits.length}</div>
                    {todoHits.map((item) => (
                      <ItemHit
                        key={item.id}
                        item={item}
                        kind="todo"
                        needle={needle}
                        currentWorkspaceId={currentWorkspaceId}
                        onOpen={() => onOpenItem(item)}
                      />
                    ))}
                  </div>
                )}
                {showNotes && noteHits.length > 0 && (
                  <div className="search-sec">
                    <div className="search-sec-hd">笔记 {noteHits.length}</div>
                    {noteHits.map((hit) => (
                      <NoteHit
                        key={`${hit.day}|${hit.note.id}`}
                        hit={hit}
                        needle={needle}
                        currentWorkspaceId={currentWorkspaceId}
                        onOpen={() => onOpenNote(hit.day, hit.note.id)}
                      />
                    ))}
                  </div>
                )}
                {showRuns && runHits.length > 0 && (
                  <div className="search-sec">
                    <div className="search-sec-hd">运行 {runHits.length}</div>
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
          ) : (
            <>
              {showMissed && (
                <div className="find-attention">
                  <div className="find-sec-hd">需要你决定 · {view.missed.length}</div>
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
              )}

              {feed.length > 0 && (
                <>
                  <div className="find-sec-hd">最近动态</div>
                  {groups.map(([day, entries]) => (
                    <div key={day} className="find-day">
                      <div className="find-day-hd">{dayLabel(day, now)}</div>
                      {entries.map((entry) => (
                        <ActivityRow
                          key={activityKey(entry)}
                          entry={entry}
                          view={view}
                          now={now}
                          needle={needle}
                          currentWorkspaceId={currentWorkspaceId}
                          onOpenItem={onOpenItem}
                          onOpenNote={onOpenNote}
                          onRerun={onRerun}
                        />
                      ))}
                    </div>
                  ))}
                </>
              )}

              {feedEmpty && <div className="search-hint">{emptyHint}</div>}

              {filter === 'run' && view.runs.length > 0 && (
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

function ItemHit({
  item,
  kind,
  needle,
  currentWorkspaceId,
  onOpen,
}: {
  item: ViewItem;
  kind: 'task' | 'todo';
  needle: string;
  currentWorkspaceId: string | null;
  onOpen: () => void;
}) {
  return (
    <button className="search-row" onClick={onOpen}>
      <span className="search-type" data-kind={kind}>
        {kind === 'task' ? '任务' : '待办'}
      </span>
      <span className="search-main">
        <span className="search-title" data-done={item.done}>
          {item.title}
        </span>
        <span className="search-meta">
          {item.whenLabel}
          {item.rrule ? ` · ↻ ${item.repeatLabel}` : ''}
          {item.triggers.some((t) => t.action.kind === 'agent') ? ' · agent' : ''}
          {item.workspaceId && item.workspaceId !== currentWorkspaceId
            ? ` · ${workspaceLabel(item.workspaceId)}`
            : ''}
        </span>
        {item.note && (
          <span className="search-snippet">{snippet(stripMarkdown(item.note), needle)}</span>
        )}
      </span>
    </button>
  );
}

function NoteHit({
  hit,
  needle,
  currentWorkspaceId,
  onOpen,
}: {
  hit: { day: string; note: DayNote };
  needle: string;
  currentWorkspaceId: string | null;
  onOpen: () => void;
}) {
  return (
    <button className="search-row" onClick={onOpen}>
      <span className="search-type" data-kind="note">
        笔记
      </span>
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

function ActivityRow({
  entry,
  view,
  now,
  needle,
  currentWorkspaceId,
  onOpenItem,
  onOpenNote,
  onRerun,
}: {
  entry: ActivityEntry;
  view: Views;
  now: Date;
  needle: string;
  currentWorkspaceId: string | null;
  onOpenItem: (item: ViewItem) => void;
  onOpenNote: (day: string, noteId: string) => void;
  onRerun: (key: string) => void;
}) {
  if (entry.kind === 'run') {
    return (
      <RunRow
        run={entry.run}
        now={now}
        onOpen={itemLookup(view, entry.run, onOpenItem)}
        onRerun={isRerunnable(entry.run) ? () => onRerun(entry.run.key) : undefined}
      />
    );
  }

  if (entry.kind === 'completed') {
    const item = view.items.find((i) => i.id === entry.itemId);
    return (
      <div className="find-row">
        <span className="find-ico done" aria-hidden="true">
          <CheckIcon />
        </span>
        <button className="find-main" onClick={() => item && onOpenItem(item)} disabled={!item}>
          <span className="find-title" data-done="true">
            {entry.title}
          </span>
          <span className="find-meta">
            完成 · {entry.hasTime && !entry.allDay ? '任务' : '待办'} ·{' '}
            {formatWhen(new Date(entry.at), now)}
          </span>
        </button>
      </div>
    );
  }

  return (
    <div className="find-row">
      <span className="find-ico" aria-hidden="true">
        <NoteIcon />
      </span>
      <button className="find-main" onClick={() => onOpenNote(entry.day, entry.noteId)}>
        <span className="find-title">
          笔记 · {formatDay(dayStart(entry.day))} · {formatTime(new Date(entry.at))}
        </span>
        <span className="find-snippet">{snippet(stripMarkdown(entry.text), needle)}</span>
        {entry.scope !== (currentWorkspaceId ?? '') && (
          <span className="find-meta">{entry.scope ? workspaceLabel(entry.scope) : '全局'}</span>
        )}
      </button>
    </div>
  );
}

function activityKey(entry: ActivityEntry): string {
  if (entry.kind === 'run') return `run|${entry.run.key}`;
  if (entry.kind === 'completed') return `done|${entry.itemId}|${entry.at}`;
  return `note|${entry.noteId}`;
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
