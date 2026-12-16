/**
 * The day page: the three things the planner is actually for.
 *
 * One day, three blocks — 任务 (things with a time), 待办 (things for the
 * day without a time), and 笔记 (what the user wrote). 逾期 is a quiet safety
 * net, shown only when something is actually in it. The undated backlog has its
 * own sheet, opened from the calendar header — it does not sit on this page at
 * all, so no date repeats it.
 */
import { useMemo, useState, type ReactNode } from 'react';
import type { MonthOccurrence, ViewItem } from '../../core/view.js';
import type { DayNote, RunRecord } from '../../core/types.js';
import { dayKey, dayStart, formatDay, formatTime, weekdayLong, workspaceLabel } from '../../core/time.js';
import { Chevron, PauseIcon, PlayIcon, PlusIcon } from './icons.js';
import { Markdown } from './markdown.js';
import { stripMarkdown } from '../../core/markdown.js';

export function DayDashboard({
  day,
  byDay,
  items,
  notes,
  runs,
  currentWorkspaceId,
  onToggle,
  onPauseItem,
  onOpenItem,
  onEditNote,
  onNewNote,
  onNewItem,
  onToggleNoteTask,
  onDeleteItem,
  onDeleteNote,
}: {
  day: string;
  byDay: Record<string, MonthOccurrence[]> | null;
  items: ViewItem[];
  notes: Record<string, DayNote[]>;
  runs: RunRecord[];
  currentWorkspaceId: string | null;
  onToggle: (itemId: string, occurrenceKey: string) => void;
  onPauseItem: (item: ViewItem, paused: boolean) => void;
  onOpenItem: (item: ViewItem) => void;
  onEditNote: (note: DayNote) => void;
  onNewNote: () => void;
  onNewItem: (mode: 'task' | 'todo') => void;
  onToggleNoteTask: (noteId: string, text: string) => void;
  onDeleteItem: (item: ViewItem) => void;
  onDeleteNote: (note: DayNote) => void;
}) {
  const date = dayStart(day);
  const today = dayKey(new Date());
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  /** Latest execution result for each occurrence, to show on the task row. */
  const latestRunByOccurrence = useMemo(() => {
    const map = new Map<string, RunRecord>();
    for (const run of runs) {
      const key = `${run.itemId}|${run.occurrenceKey}`;
      const current = map.get(key);
      if (!current || (run.firedAt ?? run.dueAt) >= (current.firedAt ?? current.dueAt)) {
        map.set(key, run);
      }
    }
    return map;
  }, [runs]);

  const dayOccurrences = byDay?.[day] ?? [];
  const scheduled = dayOccurrences
    .filter((o) => !o.allDay)
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
  const todos = dayOccurrences.filter((o) => o.allDay);

  /**
   * One-off items whose day has passed and are still open.
   *
   * Repeating items are deliberately excluded: their "current" completion is
   * about the nearest occurrence, not the first one, and calling a weekly task
   * overdue every week after its first run would be noise. A missed firing is
   * the run log's job, not this list's.
   */
  const overdue = items
    .filter((i) => !i.rrule && !i.done && i.start && dayKey(new Date(i.start)) < today)
    .sort((a, b) => (a.start ?? '') < (b.start ?? '') ? -1 : 1);

  const noteEntries = (notes[day] ?? [])
    .filter((note) => note.text.trim())
    .sort((a, b) =>
      a.createdAt === b.createdAt
        ? a.id.localeCompare(b.id)
        : a.createdAt < b.createdAt
          ? -1
          : 1,
    );

  return (
    <div className="day-pane">
      <div className="day-hd">
        <div className="day-hd-date">
          <span className="day-hd-d">{formatDay(date)}</span>
          <span className="day-hd-w">· {weekdayLong(date)}</span>
          {day === today && <span className="today-pill">今天</span>}
        </div>
      </div>

      {overdue.length > 0 && (
        <Section title="逾期" count={overdue.length} tone="overdue">
          {overdue.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              timed={!item.allDay}
              currentWorkspaceId={currentWorkspaceId}
              overdue
              checkable={item.allDay}
              runStatus={latestRunByOccurrence.get(`${item.id}|${item.occurrenceKey}`)?.status}
              paused={item.paused}
              onTogglePaused={item.allDay ? undefined : () => onPauseItem(item, !item.paused)}
              onToggle={() => onToggle(item.id, item.occurrenceKey)}
              onOpen={() => onOpenItem(item)}
              onDelete={() => onDeleteItem(item)}
            />
          ))}
        </Section>
      )}

      <Section
        title="任务"
        count={scheduled.length}
        empty="这一天暂无任务"
        art="schedule"
        onAdd={() => onNewItem('task')}
      >
        {scheduled.map((occ) => {
          const item = byId.get(occ.itemId);
          return (
            <OccurrenceRow
              key={occ.key}
              occ={occ}
              item={item}
              currentWorkspaceId={currentWorkspaceId}
              checkable={false}
              runStatus={latestRunByOccurrence.get(`${occ.itemId}|${occ.key}`)?.status}
              paused={item?.paused}
              onTogglePaused={item ? () => onPauseItem(item, !item.paused) : undefined}
              onToggle={() => onToggle(occ.itemId, occ.key)}
              onOpen={() => item && onOpenItem(item)}
              onDelete={item ? () => onDeleteItem(item) : undefined}
            />
          );
        })}
      </Section>

      <Section
        title="待办"
        count={todos.length}
        empty="暂无待办"
        art="todo"
        onAdd={() => onNewItem('todo')}
      >
        {todos.map((occ) => {
          const item = byId.get(occ.itemId);
          return (
            <OccurrenceRow
              key={occ.key}
              occ={occ}
              item={item}
              currentWorkspaceId={currentWorkspaceId}
              onToggle={() => onToggle(occ.itemId, occ.key)}
              onOpen={() => item && onOpenItem(item)}
              onDelete={item ? () => onDeleteItem(item) : undefined}
            />
          );
        })}
      </Section>

      <RecordSection
        notes={noteEntries}
        currentWorkspaceId={currentWorkspaceId}
        onNew={onNewNote}
        onEdit={onEditNote}
        onToggleTask={onToggleNoteTask}
        onDelete={onDeleteNote}
      />
    </div>
  );
}

function Section({
  title,
  count,
  empty,
  art,
  tone,
  onAdd,
  children,
}: {
  title: string;
  count: number;
  empty?: string;
  art?: 'schedule' | 'todo' | 'note';
  tone?: 'overdue';
  /** Quick add for this kind of item, dated to the day being viewed. */
  onAdd?: () => void;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className="agenda-sec" data-tone={tone}>
      <div className="sec-hd-row">
        <button className="sec-hd" data-open={open} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          <span>{title}</span>
          <span className="sec-n">{count}</span>
          <Chevron dir={open ? 'down' : 'right'} />
        </button>
        {onAdd && (
          <button
            className="sec-add"
            onClick={onAdd}
            title={`新建${title}`}
            aria-label={`新建${title}`}
          >
            <PlusIcon size={15} />
          </button>
        )}
      </div>
      {open &&
        (count > 0 ? (
          children
        ) : empty ? (
          onAdd ? (
            <button
              className="sec-empty sec-empty-action"
              onClick={onAdd}
              title={`新建${title}`}
              aria-label={`新建${title}`}
            >
              <EmptyArt kind={art ?? 'schedule'} />
              <span>{empty}</span>
            </button>
          ) : (
            <div className="sec-empty">
              <EmptyArt kind={art ?? 'schedule'} />
              <span>{empty}</span>
            </div>
          )
        ) : null)}
    </div>
  );
}

function OccurrenceRow({
  occ,
  item,
  currentWorkspaceId,
  checkable = true,
  runStatus,
  paused,
  onTogglePaused,
  onToggle,
  onOpen,
  onDelete,
}: {
  occ: MonthOccurrence;
  item?: ViewItem;
  currentWorkspaceId: string | null;
  /**
   * Timed agent tasks are scheduled work, not to-dos: there is nothing for the
   * user to tick off. Their state is what the last run did (the dot), and the
   * full history lives in 查找 → 运行.
   */
  checkable?: boolean;
  runStatus?: RunRecord['status'];
  paused?: boolean;
  onTogglePaused?: () => void;
  onToggle: () => void;
  onOpen: () => void;
  onDelete?: () => void;
}) {
  const hasMeta = Boolean(
    paused || item?.rrule || (item?.workspaceId && item.workspaceId !== currentWorkspaceId),
  );
  return (
    <div
      className="evt"
      data-done={checkable ? occ.done : undefined}
      data-paused={paused ? 'true' : undefined}
      onClick={onOpen}
    >
      {checkable ? (
        <Tick done={occ.done} title={occ.title} onToggle={onToggle} />
      ) : (
        <TaskStatus status={runStatus} paused={paused} />
      )}
      <span className="evt-t">{occ.allDay ? '' : formatTime(new Date(occ.at))}</span>
      <span className="evt-main">
        <span className="evt-title">{occ.title}</span>
        {hasMeta && (
          <span className="evt-meta">
            {paused && <span className="mini-badge paused">已暂停</span>}
            {item?.rrule && <span className="mini-badge">↻ {item.repeatLabel}</span>}
            {item?.workspaceId && item.workspaceId !== currentWorkspaceId && (
              <span className="ws-badge">{workspaceLabel(item.workspaceId)}</span>
            )}
          </span>
        )}
      </span>
      {onTogglePaused && (
        <PauseButton paused={Boolean(paused)} title={occ.title} onToggle={onTogglePaused} />
      )}
      {onDelete && <DeleteButton label={`删除「${occ.title}」`} onDelete={onDelete} />}
    </div>
  );
}

function ItemRow({
  item,
  timed,
  currentWorkspaceId,
  overdue,
  checkable = true,
  runStatus,
  paused,
  onTogglePaused,
  onToggle,
  onOpen,
  onDelete,
}: {
  item: ViewItem;
  timed: boolean;
  currentWorkspaceId: string | null;
  overdue?: boolean;
  checkable?: boolean;
  runStatus?: RunRecord['status'];
  paused?: boolean;
  onTogglePaused?: () => void;
  onToggle: () => void;
  onOpen: () => void;
  onDelete?: () => void;
}) {
  return (
    <div
      className="evt"
      data-done={checkable ? item.done : undefined}
      data-paused={paused ? 'true' : undefined}
      onClick={onOpen}
    >
      {checkable ? (
        <Tick done={item.done} title={item.title} onToggle={onToggle} />
      ) : (
        <TaskStatus status={runStatus} paused={paused} />
      )}
      <span className="evt-t">{timed && item.start ? formatTime(new Date(item.start)) : ''}</span>
      <span className="evt-main">
        <span className="evt-title">{item.title}</span>
        <span className="evt-meta">
          {paused && <span className="mini-badge paused">已暂停</span>}
          {overdue && <span className="mini-badge overdue">逾期</span>}
          {overdue && <span className="evt-when">{item.whenLabel}</span>}
          {!overdue && item.rrule && <span className="mini-badge">↻ {item.repeatLabel}</span>}
          {!overdue && item.note && (
            <span className="evt-note">{stripMarkdown(item.note)}</span>
          )}
          {item.workspaceId && item.workspaceId !== currentWorkspaceId && (
            <span className="ws-badge">{workspaceLabel(item.workspaceId)}</span>
          )}
        </span>
      </span>
      {onTogglePaused && (
        <PauseButton paused={Boolean(paused)} title={item.title} onToggle={onTogglePaused} />
      )}
      {onDelete && <DeleteButton label={`删除「${item.title}」`} onDelete={onDelete} />}
    </div>
  );
}

function Tick({ done, title, onToggle }: { done: boolean; title: string; onToggle: () => void }) {
  return (
    <button
      className="tick"
      data-done={done}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      title={done ? '标记为未完成' : '标记完成'}
      aria-label={done ? `把「${title}」标记为未完成` : `把「${title}」标记完成`}
    >
      ✓
    </button>
  );
}

const RUN_STATUS_LABEL: Record<RunRecord['status'], string> = {
  ok: '上次执行成功',
  missed: '上次错过（应用没运行）',
  undelivered: '上次没送到对话',
  failed: '上次执行出错',
};

/** Read-only run indicator replacing the checkmark on scheduled agent tasks. */
function TaskStatus({ status, paused }: { status?: RunRecord['status']; paused?: boolean }) {
  const title = paused ? '已暂停，不会自动运行' : status ? RUN_STATUS_LABEL[status] : '还没有执行记录';
  return (
    <span
      className="task-status"
      data-status={paused ? 'paused' : (status ?? 'pending')}
      title={title}
      aria-label={title}
      role="img"
    />
  );
}

/** Hover-only pause / resume for a scheduled task. */
function PauseButton({
  paused,
  title,
  onToggle,
}: {
  paused: boolean;
  title: string;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="row-pause"
      title={paused ? '恢复任务' : '暂停任务'}
      aria-label={paused ? `恢复「${title}」` : `暂停「${title}」`}
      onClick={(event) => {
        event.stopPropagation();
        onToggle();
      }}
    >
      {paused ? <PlayIcon size={12} /> : <PauseIcon size={12} />}
    </button>
  );
}

/** Hover-only delete. The click is immediate; undo lives in the panel footer. */
function DeleteButton({ label, onDelete }: { label: string; onDelete: () => void }) {
  return (
    <button
      className="row-del"
      title="删除"
      aria-label={label}
      onClick={(event) => {
        event.stopPropagation();
        onDelete();
      }}
    >
      ×
    </button>
  );
}

function RecordSection({
  notes,
  currentWorkspaceId,
  onNew,
  onEdit,
  onToggleTask,
  onDelete,
}: {
  notes: DayNote[];
  currentWorkspaceId: string | null;
  onNew: () => void;
  onEdit: (note: DayNote) => void;
  onToggleTask: (noteId: string, text: string) => void;
  onDelete: (note: DayNote) => void;
}) {
  const currentKey = currentWorkspaceId ?? '';
  return (
    <Section
      title="笔记"
      count={notes.length}
      empty="暂无笔记"
      art="note"
      onAdd={onNew}
    >
      {notes.map((note) => {
        const scope = note.workspaceId ?? '';
        return (
          <div
            key={note.id}
            className="record-block"
            onClick={(event) => {
              // Links open externally via the host; checkboxes are display-only.
              const target = event.target;
              if (target instanceof Element && target.closest('a, input')) return;
              // Selecting text to copy it is not a request to edit.
              const selection = window.getSelection();
              if (selection && selection.toString().trim()) return;
              onEdit(note);
            }}
          >
            <span className="record-head">
              <span className="record-time">{formatTime(new Date(note.createdAt))}</span>
              {scope !== currentKey && (
                <span className="record-scope">
                  {note.workspaceId ? workspaceLabel(note.workspaceId) : '全局'}
                </span>
              )}
            </span>
            <Markdown
              text={note.text}
              className="record-text"
              onTaskToggle={(next) => onToggleTask(note.id, next)}
            />
            <DeleteButton
              label={
                note.workspaceId
                  ? `删除${workspaceLabel(note.workspaceId)}的这条笔记`
                  : '删除这条全局笔记'
              }
              onDelete={() => onDelete(note)}
            />
          </div>
        );
      })}
    </Section>
  );
}

/** A quiet drawing for an empty section — no illustration assets to ship. */
function EmptyArt({ kind }: { kind: 'schedule' | 'todo' | 'note' }) {
  if (kind === 'note') {
    return (
      <svg viewBox="0 0 64 50" fill="none" aria-hidden="true">
        <rect x="13.5" y="8.5" width="37" height="33" rx="6" stroke="currentColor" strokeWidth="1.6" />
        <path d="M21 19h22M21 25h22M21 31.5h13" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
        <circle cx="45" cy="33" r="2" fill="currentColor" opacity=".35" />
      </svg>
    );
  }
  return kind === 'schedule' ? (
    <svg viewBox="0 0 64 50" fill="none" aria-hidden="true">
      <rect x="9.5" y="9.5" width="45" height="34" rx="7" stroke="currentColor" strokeWidth="1.6" />
      <path d="M9.5 19.5h45" stroke="currentColor" strokeWidth="1.6" />
      <path d="M20 6v7M44 6v7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M21 29h13M21 35h8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
      <circle cx="45" cy="32" r="2" fill="currentColor" opacity=".35" />
    </svg>
  ) : (
    <svg viewBox="0 0 64 50" fill="none" aria-hidden="true">
      <rect x="11.5" y="8.5" width="41" height="33" rx="6" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M18.5 19l2.5 2.5 4-4.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M30 19.5h13M18.5 29h24.5M18.5 35h17" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
    </svg>
  );
}
