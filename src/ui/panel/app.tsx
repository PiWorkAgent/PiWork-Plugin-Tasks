/**
 * The panel shell.
 *
 * There are no tabs: the panel opens on today, with 任务 / 待办 / 记录 on
 * the day page. The three things are created from one sheet opened by the ＋ at
 * the bottom right, so the user never has to choose a category before they can
 * start typing.
 *
 * Data flow is pull-first with push on change. The panel asks for state when it
 * mounts — so a remounted panel or a window reload comes back correct — and
 * the backend pushes a fresh view after every mutation and tick.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { MonthOccurrence, RangeView, ViewItem, Views } from '../../core/view.js';
import { addDays, dayKey, dayStart } from '../../core/time.js';
import type { PiSDK } from './sdk.js';
import { CalendarView, monthGridDays, weekGridDays, type CalendarMode } from './calendar.js';
import { DayDashboard } from './day-dashboard.js';
import { Composer, Confirm, type ComposerState } from './composer.js';
import { FindSheet } from './find.js';
import { PlusIcon } from './icons.js';

/** How many days a month-grid / week request covers. */
const RANGE_DAYS = 41;

function lastDayOf(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
}

interface RunNowResponse {
  ok: boolean;
  itemTitle: string;
  results: Array<{ action: 'notify' | 'agent'; status: string; detail?: string }>;
}

export function App({ sdk }: { sdk: PiSDK }) {
  const [view, setView] = useState<Views | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** One-shot result of 「立即执行」, shown above the day page and self-clearing. */
  const [flash, setFlash] = useState<{ tone: 'ok' | 'warn'; text: string } | null>(null);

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
  const [confirmClear, setConfirmClear] = useState(false);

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
        if (composer) return;
        e.preventDefault();
        setFindOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [composer]);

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
    async (params: Record<string, unknown>): Promise<string> => {
      const res = await sdk.request<{ ok: boolean; id: string }>('item.save', params);
      await afterMutation();
      return res.id;
    },
    [sdk, afterMutation],
  );

  const deleteItem = useCallback(
    async (id: string) => {
      await sdk.request('item.remove', { id });
      await afterMutation();
    },
    [sdk, afterMutation],
  );

  const saveNote = useCallback(
    async (day: string, text: string, ws: string) => {
      await sdk.request('day.note.set', {
        day,
        text,
        mode: 'replace',
        ...(ws ? { workspaceId: ws } : {}),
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

  /**
   * 「立即执行」: the task's actions run now, its schedule stays as it is.
   *
   * A request failure (nothing to run, item gone) is rethrown so the composer
   * can show it in place and stay open; an execution outcome — including a
   * notification that could not be shown — is reported in the banner, because
   * the sheet closes either way.
   */
  const runNow = useCallback(
    async (id: string) => {
      const res = await sdk.request<RunNowResponse>('run.now', { id });
      await refresh();
      if (res.ok) {
        const what = res.results.map((r) => r.detail ?? '已完成').join('、');
        setFlash({ tone: 'ok', text: `已立即执行「${res.itemTitle}」：${what}` });
      } else {
        const bad = res.results
          .filter((r) => r.status !== 'ok')
          .map((r) => r.detail ?? '没有完成')
          .join('；');
        setFlash({ tone: 'warn', text: `「${res.itemTitle}」没有执行成功：${bad}` });
      }
    },
    [sdk, refresh],
  );

  // The banner is a one-shot receipt, not a notification the user has to
  // dismiss; it goes away on its own unless they close it first.
  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(() => setFlash(null), 6000);
    return () => clearTimeout(timer);
  }, [flash]);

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

  const missed = view?.missed.length ?? 0;
  const banner = (
    <>
      {flash && (
        <div className="flash" data-tone={flash.tone} role="status">
          <span>{flash.text}</span>
          <button className="flash-x" onClick={() => setFlash(null)} aria-label="关闭提示">
            ×
          </button>
        </div>
      )}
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
        banner={banner}
      >
        {view ? (
          <DayDashboard
            day={selectedDay}
            byDay={calView?.byDay ?? null}
            items={view.items}
            notes={view.notes}
            currentWorkspaceId={workspaceId}
            onToggle={(itemId, occurrenceKey) => void toggle(itemId, occurrenceKey)}
            onOpenItem={(item: ViewItem) => setComposer({ kind: 'item', item, day: selectedDay })}
            onEditNote={(day, ws) => setComposer({ kind: 'note', day, workspaceId: ws })}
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
          title="新建任务、待办或记录"
        >
          <PlusIcon size={22} />
        </button>
      )}

      {composer && view && (
        <Composer
          state={composer}
          notes={view.notes}
          workspaces={view.workspaces}
          currentWorkspaceId={workspaceId}
          onClose={() => setComposer(null)}
          onSaveItem={saveItem}
          onDeleteItem={deleteItem}
          onSaveNote={saveNote}
          onRunNow={runNow}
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
          onOpenNote={(day, ws) => {
            setFindOpen(false);
            setComposer({ kind: 'note', day, workspaceId: ws });
          }}
          onRerun={(key) => void rerun(key)}
          onClearRuns={() => setConfirmClear(true)}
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
    </div>
  );
}
