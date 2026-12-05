/**
 * The day page: the three things the planner is actually for.
 *
 * One day, three blocks — 任务 (things with a time), 待办 (things for the
 * day without a time), and 笔记 (what the user wrote). 逾期 and 未排期 are
 * quiet safety nets, shown only when something is actually in them: an item
 * must never become invisible just because it fell off the calendar.
 */
import { useMemo, useState, type ReactNode } from 'react';
import type { MonthOccurrence, ViewItem } from '../../core/view.js';
import type { DayNote } from '../../core/types.js';
import { dayKey, dayStart, formatDay, formatTime, weekdayLong, workspaceLabel } from '../../core/time.js';
import { Chevron, NoteIcon, SparkIcon } from './icons.js';
import { Markdown } from './markdown.js';
import { stripMarkdown } from '../../core/markdown.js';

export function DayDashboard({
  day,
  byDay,
  items,
  notes,
  currentWorkspaceId,
  onToggle,
  onOpenItem,
  onEditNote,
  onToggleNoteTask,
}: {
  day: string;
  byDay: Record<string, MonthOccurrence[]> | null;
  items: ViewItem[];
  notes: Record<string, Record<string, DayNote>>;
  currentWorkspaceId: string | null;
  onToggle: (itemId: string, occurrenceKey: string) => void;
  onOpenItem: (item: ViewItem) => void;
  onEditNote: (day: string, workspaceId: string) => void;
  onToggleNoteTask: (day: string, workspaceId: string, text: string) => void;
}) {
  const date = dayStart(day);
  const today = dayKey(new Date());
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);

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

  const undated = items.filter((i) => !i.start);

  const currentKey = currentWorkspaceId ?? '';
  const noteEntries = Object.entries(notes[day] ?? {}).filter(([, note]) => note.text.trim());
  const sortedNotes = [...noteEntries].sort(([a], [b]) =>
    a === currentKey ? -1 : b === currentKey ? 1 : a < b ? -1 : 1,
  );
  const primaryNoteKey = sortedNotes[0]?.[0] ?? currentKey;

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
              onToggle={() => onToggle(item.id, item.occurrenceKey)}
              onOpen={() => onOpenItem(item)}
            />
          ))}
        </Section>
      )}

      <Section title="任务" count={scheduled.length} empty="这一天暂无任务" art="schedule">
        {scheduled.map((occ) => {
          const item = byId.get(occ.itemId);
          return (
            <OccurrenceRow
              key={occ.key}
              occ={occ}
              item={item}
              currentWorkspaceId={currentWorkspaceId}
              onToggle={() => onToggle(occ.itemId, occ.key)}
              onOpen={() => item && onOpenItem(item)}
            />
          );
        })}
      </Section>

      <Section title="待办" count={todos.length} empty="暂无待办" art="todo">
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
            />
          );
        })}
      </Section>

      <RecordSection
        entries={sortedNotes}
        primaryKey={primaryNoteKey}
        currentKey={currentKey}
        onEdit={(key) => onEditNote(day, key)}
        onToggleTask={(key, text) => onToggleNoteTask(day, key, text)}
      />

      {undated.length > 0 && (
        <Section title="未排期" count={undated.length}>
          {undated.map((item) => (
            <ItemRow
              key={item.id}
              item={item}
              timed={false}
              currentWorkspaceId={currentWorkspaceId}
              onToggle={() => onToggle(item.id, item.occurrenceKey)}
              onOpen={() => onOpenItem(item)}
            />
          ))}
        </Section>
      )}
    </div>
  );
}

function Section({
  title,
  count,
  empty,
  art,
  tone,
  children,
}: {
  title: string;
  count: number;
  empty?: string;
  art?: 'schedule' | 'todo';
  tone?: 'overdue';
  children: ReactNode;
}) {
  const [open, setOpen] = useState(true);
  return (
    <div className="agenda-sec" data-tone={tone}>
      <button className="sec-hd" data-open={open} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        <span>{title}</span>
        <span className="sec-n">{count}</span>
        <Chevron dir={open ? 'down' : 'right'} />
      </button>
      {open &&
        (count > 0 ? (
          children
        ) : empty ? (
          <div className="sec-empty">
            <EmptyArt kind={art ?? 'schedule'} />
            <span>{empty}</span>
          </div>
        ) : null)}
    </div>
  );
}

function OccurrenceRow({
  occ,
  item,
  currentWorkspaceId,
  onToggle,
  onOpen,
}: {
  occ: MonthOccurrence;
  item?: ViewItem;
  currentWorkspaceId: string | null;
  onToggle: () => void;
  onOpen: () => void;
}) {
  const agent = item?.triggers.some((t) => t.action.kind === 'agent');
  const hasMeta = Boolean(item?.rrule || agent || (item?.workspaceId && item.workspaceId !== currentWorkspaceId));
  return (
    <div className="evt" data-done={occ.done} onClick={onOpen}>
      <Tick done={occ.done} title={occ.title} onToggle={onToggle} />
      <span className="evt-t">{occ.allDay ? '' : formatTime(new Date(occ.at))}</span>
      <span className="evt-main">
        <span className="evt-title">{occ.title}</span>
        {hasMeta && (
          <span className="evt-meta">
            {item?.rrule && <span className="mini-badge">↻ {item.repeatLabel}</span>}
            {agent && (
              <span className="mini-badge agent">
                <SparkIcon size={11} /> agent
              </span>
            )}
            {item?.workspaceId && item.workspaceId !== currentWorkspaceId && (
              <span className="ws-badge">{workspaceLabel(item.workspaceId)}</span>
            )}
          </span>
        )}
      </span>
    </div>
  );
}

function ItemRow({
  item,
  timed,
  currentWorkspaceId,
  overdue,
  onToggle,
  onOpen,
}: {
  item: ViewItem;
  timed: boolean;
  currentWorkspaceId: string | null;
  overdue?: boolean;
  onToggle: () => void;
  onOpen: () => void;
}) {
  return (
    <div className="evt" data-done={item.done} onClick={onOpen}>
      <Tick done={item.done} title={item.title} onToggle={onToggle} />
      <span className="evt-t">{timed && item.start ? formatTime(new Date(item.start)) : ''}</span>
      <span className="evt-main">
        <span className="evt-title">{item.title}</span>
        <span className="evt-meta">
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

function RecordSection({
  entries,
  primaryKey,
  currentKey,
  onEdit,
  onToggleTask,
}: {
  entries: Array<[string, DayNote]>;
  primaryKey: string;
  currentKey: string;
  onEdit: (key: string) => void;
  onToggleTask: (key: string, text: string) => void;
}) {
  return (
    <div className="agenda-sec record-sec">
      <div className="sec-hd">
        <span>笔记</span>
        {entries.length > 1 && <span className="sec-n">{entries.length}</span>}
        <span className="grow" />
        <button className="icon-btn" onClick={() => onEdit(primaryKey)} title="编辑笔记" aria-label="编辑笔记">
          <NoteIcon />
        </button>
      </div>
      {entries.length === 0 ? (
        <button className="record-empty" onClick={() => onEdit(currentKey)}>
          <NoteIcon />
          <span>写下今天的笔记</span>
        </button>
      ) : (
        entries.map(([key, note]) => (
          <div
            key={key}
            className="record-block"
            onClick={(event) => {
              // Links open externally via the host; checkboxes are display-only.
              const target = event.target;
              if (target instanceof Element && target.closest('a, input')) return;
              // Selecting text to copy it is not a request to edit.
              const selection = window.getSelection();
              if (selection && selection.toString().trim()) return;
              onEdit(key);
            }}
          >
            {(entries.length > 1 || key !== currentKey) && (
              <span className="record-scope">{key ? workspaceLabel(key) : '全局'}</span>
            )}
            <Markdown
              text={note.text}
              className="record-text"
              onTaskToggle={(next) => onToggleTask(key, next)}
            />
          </div>
        ))
      )}
    </div>
  );
}

/** A quiet drawing for an empty section — no illustration assets to ship. */
function EmptyArt({ kind }: { kind: 'schedule' | 'todo' }) {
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
