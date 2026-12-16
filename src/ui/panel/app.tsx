/**
 * The panel shell.
 *
 * There are no tabs: the panel opens on today, with 任务 / 待办 / 笔记 on
 * the day page. The three things are created from one sheet opened by the ＋ at
 * the bottom right, so the user never has to choose a category before they can
 * start typing.
 *
 * Data flow is pull-first with push on change. The panel asks for state when it
 * mounts — so a remounted panel or a window reload comes back correct — and
 * the backend pushes a fresh view after every mutation and tick.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MonthOccurrence, RangeView, ViewItem, Views } from '../../core/view.js';
import type { DayNote } from '../../core/types.js';
import { addDays, dayKey, dayStart, toLocalIso } from '../../core/time.js';
import type { PiSDK } from './sdk.js';
import { CalendarView, monthGridDays, weekGridDays, type CalendarMode } from './calendar.js';
import { DayDashboard } from './day-dashboard.js';
import { Composer, Confirm, type ComposerState } from './composer.js';
import { FindSheet } from './find.js';
import { InboxSheet } from './inbox.js';
import { PlusIcon } from './icons.js';

/** How many days a month-grid / week request covers. */
const RANGE_DAYS = 41;

/** How long a quick delete can be taken back. */
const UNDO_MS = 5000;

/** One deletion the undo bar can put back. */
type DeletedEntry =
  | {
      kind: 'item';
      /** The backend's `item.remove` snapshot, opaque to the panel. */
      snapshot: unknown;
      completedAt?: Record<string, string>;
    }
  | { kind: 'note'; day: string; note: DayNote };

/** One deletion (or batch) waiting for its undo window to close. */
interface UndoDelete {
  /** The text shown in the undo bar, e.g. 已删除「买菜」. */
  label: string;
  entries: DeletedEntry[];
}

function lastDayOf(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

export function App({ sdk }: { sdk: PiSDK }) {
  const [view, setView] = useState<Views | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Which workspace this panel serves. Null until the host says (or forever, in
  // a host that predates protocol 7) — then everything is simply global.
  const [workspaceId, setWorkspaceId] = useState<string | null>(null);

  // The calendar: which view, which month, and which day its page is about.
  const [calMode, setCalMode] = useState<CalendarMode>('day');
  const [cursor, setCursor] = useState(() => new Date());
  const [selectedDay, setSelectedDay] = useState(() => dayKey(new Date()));
  const [calView, setCalView] = useState<{ byDay: Record<string, MonthOccurrence[]> } | null>(null);

  const [composer, setComposer] = useState<ComposerState | null>(null);
  const [findOpen, setFindOpen] = useState(false);
  const [backlogOpen, setBacklogOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmIgnoreAll, setConfirmIgnoreAll] = useState(false);
  const [undo, setUndo] = useState<UndoDelete | null>(null);
  const undoTimer = useRef<number | null>(null);

  // First day of the range the calendar needs. Day mode needs the whole mini
  // month, month mode the whole 42-day grid, week mode seven days. Keyed by
  // string, so selecting another day inside the same grid does not re-fetch.
  const calKey = useMemo(() => {
    if (calMode === 'week') return dayKey(weekGridDays(selectedDay)[0]!);
    return dayKey(monthGridDays(cursor)[0]!);
  }, [calMode, cursor, selectedDay]);

  const refresh = useCallback(async () => {
    try {
      setView(await sdk.request<Views>('state.get'));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [sdk]);

  const loadCalendar = useCallback(
    async (mode: CalendarMode, fromKey: string) => {
      try {
        const from = dayStart(fromKey);
        const days = mode === 'week' ? 6 : RANGE_DAYS;
        const v = await sdk.request<RangeView>('range.get', {
          from: dayKey(from),
          to: dayKey(addDays(from, days)),
        });
        setCalView({ byDay: v.byDay });
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sdk],
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (sdk.workspace !== undefined) setWorkspaceId(sdk.workspace ?? null);
    sdk.onWorkspace?.((next) => setWorkspaceId(next));
  }, [sdk]);

  useEffect(() => {
    void loadCalendar(calMode, calKey);
  }, [calMode, calKey, loadCalendar]);

  // ⌘K / Ctrl K, the shortcut people already use for “find something”. It does
  // nothing while another sheet is open — the sheets own the screen at that
  // point, and stacking a second one would just be a trap.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        if (composer || backlogOpen) return;
        e.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composer, backlogOpen]);

  // Backend pushes. The ref keeps the latest handler without re-subscribing.
  useEffect(() => {
    sdk.onMessage((payload) => {
      const p = payload as { kind?: string; event?: string; data?: Views } | undefined;
      if (p?.kind === 'event' && p.event === 'ui.render' && p.data) setView(p.data);
    });
  }, [sdk]);

  const afterMutation = useCallback(async () => {
    await refresh();
    await loadCalendar(calMode, calKey);
  }, [refresh, loadCalendar, calMode, calKey]);

  const saveItem = useCallback(
    async (params: Record<string, unknown>) => {
      await sdk.request('item.save', params);
      await afterMutation();
    },
    [sdk, afterMutation],
  );

  /**
   * Put an undated item onto a day, all-day. This is the one action the
   * backlog exists for, so it goes through `item.save` directly instead of
   * making the user reopen the editor.
   */
  const scheduleItem = useCallback(
    async (item: ViewItem, day: string) => {
      try {
        await saveItem({ id: item.id, start: toLocalIso(dayStart(day)), allDay: true, end: null });
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [saveItem],
  );

  const deleteItem = useCallback(
    async (id: string) => {
      await sdk.request('item.remove', { id });
      await afterMutation();
    },
    [sdk, afterMutation],
  );

  const clearUndoTimer = useCallback(() => {
    if (undoTimer.current !== null) {
      window.clearTimeout(undoTimer.current);
      undoTimer.current = null;
    }
  }, []);

  useEffect(() => () => clearUndoTimer(), [clearUndoTimer]);

  /**
   * Show the undo bar for one deletion (or batch). A second deletion replaces
   * the first — only the latest one is taken back, which is how a single-slot
   * toast is expected to behave.
   */
  const showUndo = useCallback(
    (label: string, entries: DeletedEntry[]) => {
      clearUndoTimer();
      setUndo({ label, entries });
      undoTimer.current = window.setTimeout(() => {
        undoTimer.current = null;
        setUndo(null);
      }, UNDO_MS);
    },
    [clearUndoTimer],
  );

  /** Quick delete from the day page: remove now, offer 5 seconds to undo. */
  const removeItem = useCallback(
    async (item: ViewItem) => {
      try {
        const result = await sdk.request<{
          ok: boolean;
          item?: unknown;
          completedAt?: Record<string, string>;
        }>('item.remove', { id: item.id });
        await afterMutation();
        if (result.item) {
          showUndo(`已删除「${item.title}」`, [
            { kind: 'item', snapshot: result.item, completedAt: result.completedAt },
          ]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sdk, afterMutation, showUndo],
  );

  const removeNote = useCallback(
    async (noteId: string) => {
      try {
        const result = await sdk.request<{ ok: boolean; day?: string; note?: DayNote }>(
          'note.remove',
          { id: noteId },
        );
        await afterMutation();
        if (result.note && result.day) {
          showUndo('已删除「这一条笔记」', [
            { kind: 'note', day: result.day, note: result.note },
          ]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sdk, afterMutation, showUndo],
  );

  /**
   * Multi-delete from the find sheet: one request per hit (the backend removes
   * one thing at a time), one refresh and one undo step for the whole batch.
   */
  const removeMany = useCallback(
    async (
      targets: Array<
        | { kind: 'item'; item: ViewItem }
        | { kind: 'note'; day: string; note: DayNote }
      >,
    ) => {
      const entries: DeletedEntry[] = [];
      const failures: string[] = [];
      for (const target of targets) {
        try {
          if (target.kind === 'item') {
            const result = await sdk.request<{
              ok: boolean;
              item?: unknown;
              completedAt?: Record<string, string>;
            }>('item.remove', { id: target.item.id });
            if (result.item) {
              entries.push({
                kind: 'item',
                snapshot: result.item,
                completedAt: result.completedAt,
              });
            }
          } else {
            const result = await sdk.request<{ ok: boolean; day?: string; note?: DayNote }>(
              'note.remove',
              { id: target.note.id },
            );
            if (result.note && (result.day ?? target.day)) {
              entries.push({
                kind: 'note',
                day: result.day ?? target.day,
                note: result.note,
              });
            }
          }
        } catch (err) {
          failures.push(err instanceof Error ? err.message : String(err));
        }
      }
      await afterMutation();
      if (entries.length > 0) {
        const label =
          entries.length === 1 && targets[0]?.kind === 'item'
            ? `已删除「${targets[0].item.title}」`
            : `已删除 ${entries.length} 项`;
        showUndo(label, entries);
      }
      if (failures.length > 0) setError(`有 ${failures.length} 项没能删除：${failures[0]}`);
    },
    [sdk, afterMutation, showUndo],
  );

  const performUndo = useCallback(async () => {
    if (!undo) return;
    clearUndoTimer();
    const pending = undo;
    setUndo(null);
    try {
      for (const entry of pending.entries) {
        if (entry.kind === 'item') {
          await sdk.request('item.restore', {
            item: entry.snapshot,
            completedAt: entry.completedAt,
          });
        } else {
          await sdk.request('note.restore', { day: entry.day, note: entry.note });
        }
      }
      await afterMutation();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [undo, sdk, afterMutation, clearUndoTimer]);

  const runItemNow = useCallback(
    async (id: string, triggerId?: string) => {
      const result = await sdk.request<{ ok: boolean; status: string; detail?: string }>('item.run', {
        id,
        ...(triggerId ? { triggerId } : {}),
      });
      await afterMutation();
      return result;
    },
    [sdk, afterMutation],
  );

  const saveNote = useCallback(
    async (day: string, text: string, ws: string, noteId?: string) => {
      await sdk.request('note.save', {
        day,
        text,
        workspaceId: ws,
        ...(noteId ? { id: noteId } : {}),
      });
      // A note written for another day should be visible when the sheet
      // closes, so follow it there.
      setSelectedDay(day);
      setCursor(dayStart(day));
      setCalMode('day');
      await refresh();
    },
    [sdk, refresh],
  );

  /** A checkbox in the day view's rendered note: write the rewritten Markdown. */
  const toggleNoteTask = useCallback(
    async (noteId: string, text: string) => {
      try {
        await sdk.request('note.save', { id: noteId, text });
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sdk, refresh],
  );

  const toggle = useCallback(
    async (itemId: string, occurrenceKey: string) => {
      try {
        await sdk.request('item.toggle', { id: itemId, occurrenceKey });
        await afterMutation();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sdk, afterMutation],
  );

  /** Pause / resume a scheduled task (triggers off / on, task kept). */
  const pauseItem = useCallback(
    async (item: ViewItem, paused: boolean) => {
      try {
        await sdk.request('item.pause', { id: item.id, paused });
        await afterMutation();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sdk, afterMutation],
  );

  const rerun = useCallback(
    async (key: string) => {
      try {
        await sdk.request('run.rerun', { key });
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sdk, refresh],
  );

  const dismissRun = useCallback(
    async (key: string) => {
      try {
        await sdk.request('run.dismiss', { key });
        await refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [sdk, refresh],
  );

  /** Batch 忽略 from the find sheet: one `run.dismiss` per key, one refresh. */
  const dismissMany = useCallback(
    async (keys: string[]) => {
      const failures: string[] = [];
      for (const key of keys) {
        try {
          await sdk.request('run.dismiss', { key });
        } catch (err) {
          failures.push(err instanceof Error ? err.message : String(err));
        }
      }
      await refresh();
      if (failures.length > 0) setError(`有 ${failures.length} 条没能忽略：${failures[0]}`);
    },
    [sdk, refresh],
  );

  const clearRuns = useCallback(async () => {
    try {
      await sdk.request('run.clear', {});
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [sdk, refresh]);

  /**
   * Move the calendar and take the selection with it.
   *
   * The header's arrows mean "one day" in day view, "one week" in week view and
   * "one month" in month view. The selected day follows, because the day page
   * and the grid must not be about two different dates.
   */
  const shiftCalendar = (dir: number): void => {
    if (calMode === 'month') {
      const next = new Date(cursor);
      const dayOfMonth = next.getDate();
      next.setDate(1);
      next.setMonth(next.getMonth() + dir);
      next.setDate(Math.min(dayOfMonth, lastDayOf(next)));
      setCursor(next);
      setSelectedDay(
        dayKey(
          new Date(next.getFullYear(), next.getMonth(), Math.min(dayStart(selectedDay).getDate(), lastDayOf(next))),
        ),
      );
      return;
    }
    const step = calMode === 'week' ? 7 : 1;
    const next = addDays(dayStart(selectedDay), dir * step);
    setCursor(next);
    setSelectedDay(dayKey(next));
  };

  const goToday = (): void => {
    const d = new Date();
    setCursor(d);
    setSelectedDay(dayKey(d));
  };

  /** Jump to a year/month from the title picker, keeping the day-of-month. */
  const jumpMonth = useCallback(
    (year: number, month: number) => {
      const target = new Date(year, month, 1);
      const last = lastDayOf(target);
      const dayOfMonth = Math.min(dayStart(selectedDay).getDate(), last);
      const next = new Date(year, month, dayOfMonth);
      setCursor(next);
      setSelectedDay(dayKey(next));
    },
    [selectedDay],
  );

  /**
   * Selecting a day from the month or week grid also opens its day page — the
   * grid is an overview, the day page is where the three things live. From the
   * mini month it is a no-op, because that view is already a day page.
   */
  const selectDay = (day: string): void => {
    setSelectedDay(day);
    setCursor(dayStart(day));
    if (calMode !== 'day') setCalMode('day');
  };

  const openItemById = (id: string): void => {
    const item = view?.items.find((i) => i.id === id);
    if (item) setComposer({ kind: 'item', item, day: selectedDay });
  };

  /**
   * Open a note by id. Search and the activity feed know the id, but a note
   * may have been moved to another day since that entry was written, so every
   * day is scanned rather than trusting the hint day.
   */
  const openNoteById = (noteId: string): void => {
    for (const [day, list] of Object.entries(view?.notes ?? {})) {
      const note = list.find((entry) => entry.id === noteId);
      if (!note) continue;
      setFindOpen(false);
      setBacklogOpen(false);
      setComposer({
        kind: 'note',
        day,
        workspaceId: note.workspaceId ?? '',
        entry: note,
      });
      return;
    }
  };

  const backlogItems = useMemo(() => view?.items.filter((i) => !i.start) ?? [], [view]);
  const backlogCount = backlogItems.filter((i) => !i.done).length;

  const missed = view?.missed.length ?? 0;
  const banner = (
    <>
      {error && <div className="err">{error}</div>}
      {view?.truncated.length ? (
        <div className="warn">
          有 {view.truncated.length} 条事项的重复规则展开次数过多，本次只计算了前一部分。
          检查一下重复规则是不是设得太密（比如每秒一次）。
        </div>
      ) : null}
      {missed > 0 && (
        <button className="miss-banner" onClick={() => setFindOpen(true)}>
          <b>有 {missed} 个任务没送到</b>
          <span>去处理 ›</span>
        </button>
      )}
    </>
  );

  return (
    <div className="app">
      <CalendarView
        mode={calMode}
        onMode={setCalMode}
        byDay={calView?.byDay ?? null}
        cursor={cursor}
        selectedDay={selectedDay}
        notes={view?.notes ?? {}}
        onPrev={() => shiftCalendar(-1)}
        onNext={() => shiftCalendar(1)}
        onToday={goToday}
        onSelectDay={selectDay}
        onCreateForDay={(day) => setComposer({ kind: 'new', day })}
        onOpenItem={openItemById}
        onJumpMonth={jumpMonth}
        onOpenFind={() => setFindOpen(true)}
        missedCount={missed}
        backlogCount={backlogCount}
        onOpenBacklog={() => setBacklogOpen(true)}
        banner={banner}
      >
        {view ? (
          <DayDashboard
            day={selectedDay}
            byDay={calView?.byDay ?? null}
            items={view.items}
            notes={view.notes}
            runs={view.runs}
            currentWorkspaceId={workspaceId}
            onToggle={(itemId, occurrenceKey) => void toggle(itemId, occurrenceKey)}
            onPauseItem={(item, paused) => void pauseItem(item, paused)}
            onOpenItem={(item: ViewItem) => setComposer({ kind: 'item', item, day: selectedDay })}
            onEditNote={(note) =>
              setComposer({
                kind: 'note',
                day: selectedDay,
                workspaceId: note.workspaceId ?? '',
                entry: note,
              })
            }
            onNewNote={() =>
              setComposer({ kind: 'note', day: selectedDay, workspaceId: workspaceId ?? '' })
            }
            onNewItem={(mode) => setComposer({ kind: 'new', day: selectedDay, mode })}
            onToggleNoteTask={(noteId, text) => void toggleNoteTask(noteId, text)}
            onDeleteItem={(item) => void removeItem(item)}
            onDeleteNote={(note) => void removeNote(note.id)}
          />
        ) : (
          <div className="empty">读取中…</div>
        )}
      </CalendarView>

      {view && !composer && (
        <button
          className="fab"
          onClick={() => setComposer({ kind: 'new', day: selectedDay })}
          aria-label="新建"
          title="新建任务、待办或笔记"
        >
          <PlusIcon size={22} />
        </button>
      )}

      {composer && view && (
        <Composer
          state={composer}
          workspaces={view.workspaces}
          currentWorkspaceId={workspaceId}
          onClose={() => setComposer(null)}
          onSaveItem={saveItem}
          onDeleteItem={deleteItem}
          onSaveNote={saveNote}
          onDeleteNote={(noteId) => removeNote(noteId)}
          onRunNow={runItemNow}
        />
      )}

      {backlogOpen && (
        <InboxSheet
          items={backlogItems}
          currentWorkspaceId={workspaceId}
          onClose={() => setBacklogOpen(false)}
          onSchedule={(item, day) => void scheduleItem(item, day)}
          onToggle={(item) => void toggle(item.id, item.occurrenceKey)}
          onOpenItem={(item) => {
            setBacklogOpen(false);
            setComposer({ kind: 'item', item, day: selectedDay });
          }}
        />
      )}

      {findOpen && view && (
        <FindSheet
          view={view}
          currentWorkspaceId={workspaceId}
          onClose={() => setFindOpen(false)}
          onOpenItem={(item) => {
            setFindOpen(false);
            setComposer({ kind: 'item', item, day: selectedDay });
          }}
          onOpenNote={(_day, noteId) => openNoteById(noteId)}
          onToggleItem={(item) => void toggle(item.id, item.occurrenceKey)}
          onPauseItem={(item, paused) => void pauseItem(item, paused)}
          onRerun={(key) => void rerun(key)}
          onDismiss={(key) => void dismissRun(key)}
          onClearRuns={() => setConfirmClear(true)}
          onDeleteItem={(item) => void removeItem(item)}
          onDeleteNote={(_day, noteId) => void removeNote(noteId)}
          onDeleteMany={removeMany}
          onIgnoreAll={() => setConfirmIgnoreAll(true)}
        />
      )}

      {confirmIgnoreAll && view && (
        <Confirm
          title={`忽略全部 ${view.missed.length} 条错过记录？`}
          body="忽略后这些记录不再提醒补跑，也不会再出现在这里。"
          confirmLabel="全部忽略"
          onCancel={() => setConfirmIgnoreAll(false)}
          onConfirm={() => {
            setConfirmIgnoreAll(false);
            void dismissMany(view.missed.map((run) => run.key));
          }}
        />
      )}

      {confirmClear && (
        <Confirm
          title="清空任务运行记录？"
          body="运行记录只是历史，清掉不影响任何任务本身。"
          confirmLabel="清空"
          onCancel={() => setConfirmClear(false)}
          onConfirm={() => {
            setConfirmClear(false);
            void clearRuns();
          }}
        />
      )}

      {undo && (
        <div className="undo-bar" role="status">
          <span className="undo-text">{undo.label}</span>
          <button className="undo-btn" onClick={() => void performUndo()}>
            撤销
          </button>
        </div>
      )}
    </div>
  );
}
