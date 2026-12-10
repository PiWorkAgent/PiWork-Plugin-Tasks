/**
 * The calendar shell: a fixed month header and a scrolling month/week/day pane.
 *
 * The day page is not drawn here — it is passed in as children — because it is
 * a different kind of surface: a month cell says *that* something happens, the
 * day page says what. The header stays outside the scroll container so the
 * view switch and the run-log entry do not scroll away with the content.
 */
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { MonthOccurrence } from '../../core/view.js';
import type { DayNote } from '../../core/types.js';
import { toLunar } from '../../core/lunar.js';
import {
  addDays,
  dayKey,
  dayStart,
  formatMonth,
  formatTime,
  startOfWeekMonday,
  weekdayLabel,
} from '../../core/time.js';
import { Chevron, ListIcon, PlusIcon, SearchIcon } from './icons.js';

export type CalendarMode = 'day' | 'month' | 'week';

const CELL_EVENTS = 3;
const WEEK_HEAD = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
const MODES: Array<{ mode: CalendarMode; label: string }> = [
  { mode: 'day', label: '日' },
  { mode: 'month', label: '月' },
  { mode: 'week', label: '周' },
];

/** The 42 days of the month grid containing `cursor`, Monday first. */
export function monthGridDays(cursor: Date): Date[] {
  const first = new Date(cursor.getFullYear(), cursor.getMonth(), 1);
  const start = startOfWeekMonday(first);
  return Array.from({ length: 42 }, (_, i) => addDays(start, i));
}

/** The seven days of the week containing `day`, Monday first. */
export function weekGridDays(day: string): Date[] {
  const start = startOfWeekMonday(dayStart(day));
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function CalendarView({
  mode,
  onMode,
  byDay,
  cursor,
  selectedDay,
  notes,
  onPrev,
  onNext,
  onToday,
  onSelectDay,
  onCreateForDay,
  onOpenItem,
  onJumpMonth,
  onOpenFind,
  missedCount,
  backlogCount,
  onOpenBacklog,
  banner,
  children,
}: {
  mode: CalendarMode;
  onMode: (mode: CalendarMode) => void;
  byDay: Record<string, MonthOccurrence[]> | null;
  cursor: Date;
  selectedDay: string;
  notes: Record<string, DayNote[]>;
  onPrev: () => void;
  onNext: () => void;
  onToday: () => void;
  onSelectDay: (day: string) => void;
  /** Opens the create sheet already dated to this day (week column ＋). */
  onCreateForDay: (day: string) => void;
  /** Opens an existing item from a week chip. */
  onOpenItem: (itemId: string) => void;
  /** Jump to a year/month from the title picker, keeping the day-of-month. */
  onJumpMonth: (year: number, month: number) => void;
  onOpenFind: () => void;
  missedCount: number;
  /** Open undated items — the badge on the 未排期 entry. */
  backlogCount: number;
  onOpenBacklog: () => void;
  banner?: ReactNode;
  /** The day page, rendered in day mode. */
  children?: ReactNode;
}) {
  const todayKey = dayKey(new Date());
  const monthDays = useMemo(() => monthGridDays(cursor), [cursor]);
  const weekDays = useMemo(() => weekGridDays(selectedDay), [selectedDay]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => cursor.getFullYear());

  useEffect(() => {
    if (!pickerOpen) return;
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') setPickerOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pickerOpen]);

  const hasNote = (day: string): boolean =>
    (notes[day] ?? []).some((note) => note.text.trim().length > 0);

  const navLabel = mode === 'day' ? '前一天' : mode === 'week' ? '上一周' : '上个月';
  const navLabelNext = mode === 'day' ? '后一天' : mode === 'week' ? '下一周' : '下个月';

  return (
    <>
      <div className="cal-hd">
        <div className="cal-title-wrap">
          <button
            className="cal-title-btn"
            aria-haspopup="dialog"
            aria-expanded={pickerOpen}
            title="切换年月"
            onClick={() => {
              setPickerYear(cursor.getFullYear());
              setPickerOpen((v) => !v);
            }}
          >
            <span>{formatMonth(cursor)}</span>
            <Chevron dir={pickerOpen ? 'up' : 'down'} size={14} />
          </button>
          {pickerOpen && (
            <>
              <div className="picker-backdrop" onClick={() => setPickerOpen(false)} />
              <div className="month-picker" role="dialog" aria-label="选择年月">
                <div className="mp-year">
                  <button className="icon-btn" onClick={() => setPickerYear((y) => y - 1)} aria-label="上一年">
                    <Chevron dir="left" />
                  </button>
                  <span>{pickerYear}年</span>
                  <button className="icon-btn" onClick={() => setPickerYear((y) => y + 1)} aria-label="下一年">
                    <Chevron dir="right" />
                  </button>
                </div>
                <div className="mp-grid">
                  {Array.from({ length: 12 }, (_, m) => (
                    <button
                      key={m}
                      className="mp-month"
                      data-on={pickerYear === cursor.getFullYear() && m === cursor.getMonth()}
                      onClick={() => {
                        onJumpMonth(pickerYear, m);
                        setPickerOpen(false);
                      }}
                    >
                      {m + 1}月
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
        <div className="cal-nav" role="group" aria-label="切换日期">
          <button onClick={onPrev} aria-label={navLabel} title={navLabel}>
            <Chevron dir="left" />
          </button>
          <button className="today" onClick={onToday}>
            今天
          </button>
          <button onClick={onNext} aria-label={navLabelNext} title={navLabelNext}>
            <Chevron dir="right" />
          </button>
        </div>
        <span className="grow" />
        <div className="mode-tabs" role="group" aria-label="日历视图">
          {MODES.map((m) => (
            <button
              key={m.mode}
              className="mode-tab"
              data-on={mode === m.mode}
              aria-pressed={mode === m.mode}
              onClick={() => onMode(m.mode)}
            >
              {m.label}
            </button>
          ))}
        </div>
        <button
          className="icon-btn backlog-btn"
          onClick={onOpenBacklog}
          title={backlogCount > 0 ? `未排期（${backlogCount}）` : '未排期'}
          aria-label="未排期"
        >
          <ListIcon />
          {backlogCount > 0 && (
            <span className="count-badge">{backlogCount > 99 ? '99+' : backlogCount}</span>
          )}
        </button>
        <button className="icon-btn find-btn" onClick={onOpenFind} title="查找（⌘K）" aria-label="查找">
          <SearchIcon />
          {missedCount > 0 && (
            <span className="count-badge">{missedCount > 99 ? '99+' : missedCount}</span>
          )}
        </button>
      </div>

      <div className="body">
        {banner}

        {mode === 'month' && (
          <div className="grid">
            {WEEK_HEAD.map((d) => (
              <div key={d} className="dow">
                {d}
              </div>
            ))}
            {monthDays.map((d) => {
              const key = dayKey(d);
              const list = byDay?.[key] ?? [];
              const shown = list.slice(0, CELL_EVENTS);
              const more = list.length - shown.length;
              const lunar = toLunar(d);
              return (
                <button
                  key={key}
                  className="cell"
                  data-out={d.getMonth() !== cursor.getMonth()}
                  data-today={key === todayKey}
                  data-sel={key === selectedDay}
                  onClick={() => onSelectDay(key)}
                  title={list.length ? list.map((o) => `· ${o.title}`).join('\n') : undefined}
                >
                  <span className="cell-hd">
                    <span className="dnum">{d.getDate()}</span>
                    {lunar && (
                      <span className="lunar" data-festival={Boolean(lunar.festival)}>
                        {lunar.label}
                      </span>
                    )}
                  </span>
                  <span className="evs">
                    {shown.map((o) => (
                      <span key={o.key} className="ev" data-done={o.done}>
                        {!o.allDay && <span className="ev-t">{formatTime(new Date(o.at))}</span>}
                        <span className="ev-x">{o.title}</span>
                      </span>
                    ))}
                    {more > 0 && <span className="ev ev-more">还有 {more} 条</span>}
                  </span>
                  <span className="cell-dots">
                    {list.slice(0, 4).map((o) => (
                      <span key={o.key} className="cell-dot" data-done={o.done} />
                    ))}
                  </span>
                  {hasNote(key) && <span className="note-dot" aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}

        {mode === 'week' && (
          <div className="week">
            {weekDays.map((d) => {
              const key = dayKey(d);
              const list = byDay?.[key] ?? [];
              const lunar = toLunar(d);
              return (
                <div className="wk-col" key={key}>
                  <button
                    className="wk-hd"
                    data-today={key === todayKey}
                    data-sel={key === selectedDay}
                    onClick={() => onSelectDay(key)}
                  >
                    <span className="wk-dow">{weekdayLabel(d)}</span>
                    <span className="wk-dnum">{d.getDate()}</span>
                    {lunar && (
                      <span className="wk-lunar" data-festival={Boolean(lunar.festival)}>
                        {lunar.label}
                      </span>
                    )}
                  </button>
                  <div className="wk-evs">
                    {list.map((o) => (
                      <button
                        key={o.key}
                        className="wk-ev"
                        data-done={o.done}
                        onClick={() => onOpenItem(o.itemId)}
                        title={o.title}
                      >
                        <span className="wk-ev-t">{o.allDay ? '待办' : formatTime(new Date(o.at))}</span>
                        <span className="wk-ev-x">{o.title}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    className="wk-add"
                    onClick={() => onCreateForDay(key)}
                    aria-label={`在 ${key} 新建`}
                    title="在这一天新建"
                  >
                    <PlusIcon size={14} />
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {mode === 'day' && (
          <div className="cal-split">
            <MiniMonth
              cursor={cursor}
              selectedDay={selectedDay}
              todayKey={todayKey}
              byDay={byDay}
              hasNote={hasNote}
              onSelectDay={onSelectDay}
              onShiftMonth={(dir) => {
                const target = new Date(cursor.getFullYear(), cursor.getMonth() + dir, 1);
                const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
                target.setDate(Math.min(dayStart(selectedDay).getDate(), last));
                onSelectDay(dayKey(target));
              }}
            />
            <div className="day-pane">{children}</div>
          </div>
        )}
      </div>
    </>
  );
}

function MiniMonth({
  cursor,
  selectedDay,
  todayKey,
  byDay,
  hasNote,
  onSelectDay,
  onShiftMonth,
}: {
  cursor: Date;
  selectedDay: string;
  todayKey: string;
  byDay: Record<string, MonthOccurrence[]> | null;
  hasNote: (day: string) => boolean;
  onSelectDay: (day: string) => void;
  onShiftMonth: (dir: number) => void;
}) {
  const days = useMemo(() => monthGridDays(cursor), [cursor]);
  return (
    <div className="mini">
      <div className="mini-hd">
        <span className="mini-title">{formatMonth(cursor)}</span>
        <span className="grow" />
        <button className="icon-btn" onClick={() => onShiftMonth(-1)} aria-label="上个月" title="上个月">
          <Chevron dir="left" />
        </button>
        <button className="icon-btn" onClick={() => onShiftMonth(1)} aria-label="下个月" title="下个月">
          <Chevron dir="right" />
        </button>
      </div>
      <div className="mini-grid">
        {WEEK_HEAD.map((d) => (
          <span key={d} className="mini-dow">
            {d.replace('周', '')}
          </span>
        ))}
        {days.map((d) => {
          const key = dayKey(d);
          const count = byDay?.[key]?.length ?? 0;
          const note = hasNote(key);
          const lunar = toLunar(d);
          return (
            <button
              key={key}
              className="mini-cell"
              data-out={d.getMonth() !== cursor.getMonth()}
              data-today={key === todayKey}
              data-sel={key === selectedDay}
              onClick={() => onSelectDay(key)}
              title={lunar ? `${d.getMonth() + 1}月${d.getDate()}日 · ${lunar.label}` : undefined}
            >
              <span className="mini-num">{d.getDate()}</span>
              {lunar && (
                <span className="mini-lunar" data-festival={Boolean(lunar.festival)}>
                  {lunar.label}
                </span>
              )}
              {(count > 0 || note) && (
                <span className="mini-marks">
                  {count > 0 && <span className="mini-dot" aria-label={`${count} 条事项`} />}
                  {note && <span className="mini-note" aria-label="有笔记" />}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
