/**
 * Schedule controls for the task sheet, modelled on 千问办公's pickers.
 *
 * The repeat control is a pill with a menu (not a native select) so the extra
 * options — every hour at a given minute, every N minutes — can be presented
 * without the platform's select styling. The time control is a two-column
 * hour/minute list instead of `<input type="time">`: the native picker cannot
 * be styled, and the two columns match how these schedules are read.
 *
 * Everything is self-contained: a popover closes on outside click and Escape,
 * and opens/closes without touching the sheet's own state.
 */
import { useEffect, useRef, useState, type RefObject } from 'react';
import type { RepeatKind } from '../../core/recur.js';
import { formatDay, weekdayLabel } from '../../core/time.js';
import { CheckIcon, Chevron, ClockIcon } from './icons.js';

export const REPEAT_OPTIONS: Array<{ kind: RepeatKind; label: string }> = [
  { kind: 'none', label: '不重复' },
  { kind: 'daily', label: '每天' },
  { kind: 'weekly', label: '每周' },
  { kind: 'monthly', label: '每月' },
  { kind: 'yearly', label: '每年' },
  { kind: 'hourly', label: '每小时' },
  { kind: 'minutely', label: '间隔' },
  { kind: 'custom', label: '自定义' },
];

const pad = (n: number): string => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);
const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];

function parseDay(value: string): Date {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(year || 1970, (month || 1) - 1, day || 1);
}

function dayText(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Monday-first six-week grid, including adjacent-month days (muted). */
function monthCells(view: Date): Date[] {
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const offset = (first.getDay() + 6) % 7;
  const start = new Date(first);
  start.setDate(first.getDate() - offset);
  return Array.from({ length: 42 }, (_, i) => {
    const date = new Date(start);
    date.setDate(start.getDate() + i);
    return date;
  });
}

function usePopoverDismiss(
  root: RefObject<HTMLElement | null>,
  open: boolean,
  close: () => void,
): void {
  const closeRef = useRef(close);
  closeRef.current = close;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent): void => {
      if (root.current && !root.current.contains(event.target as Node)) closeRef.current();
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      // The sheet also listens for Escape; close only the popover first.
      event.stopPropagation();
      closeRef.current();
    };
    document.addEventListener('pointerdown', onPointer, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onPointer, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [open, root]);
}

function Check({ selected }: { selected: boolean }) {
  return selected ? <CheckIcon size={15} /> : null;
}

// ── repeat ──

export function RepeatPicker({
  value,
  onChange,
}: {
  value: RepeatKind;
  onChange: (kind: RepeatKind) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  usePopoverDismiss(root, open, () => setOpen(false));
  const current = REPEAT_OPTIONS.find((option) => option.kind === value) ?? REPEAT_OPTIONS[0];

  return (
    <div className="sched-picker" ref={root}>
      <button
        type="button"
        className="sched-pill sched-repeat"
        aria-label="重复"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{current.label}</span>
        <Chevron dir="down" size={14} />
      </button>
      {open && (
        <div className="sched-menu repeat-menu" role="listbox" aria-label="重复">
          {REPEAT_OPTIONS.map((option) => (
            <button
              key={option.kind}
              type="button"
              role="option"
              aria-selected={value === option.kind}
              className="sched-opt"
              data-on={value === option.kind}
              onClick={() => {
                onChange(option.kind);
                setOpen(false);
              }}
            >
              <span>{option.label}</span>
              <Check selected={value === option.kind} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── time ──

function TimeColumn({
  label,
  values,
  selected,
  onSelect,
}: {
  label: string;
  values: number[];
  selected: number;
  onSelect: (value: number) => void;
}) {
  const selectedRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [selected]);

  return (
    <div className="time-col">
      <div className="time-col-hd">{label}</div>
      <div className="time-list" role="listbox" aria-label={label}>
        {values.map((value) => (
          <button
            key={value}
            ref={value === selected ? selectedRef : undefined}
            type="button"
            role="option"
            aria-selected={value === selected}
            className="sched-time-opt"
            data-on={value === selected}
            onClick={() => onSelect(value)}
          >
            <span>{pad(value)}</span>
            <Check selected={value === selected} />
          </button>
        ))}
      </div>
    </div>
  );
}

export function TimePicker({
  value,
  onChange,
  grow = false,
}: {
  value: string;
  onChange: (next: string) => void;
  /** Fill the rest of the row — used when there is no date pill beside it. */
  grow?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  usePopoverDismiss(root, open, () => setOpen(false));
  const [hour, minute] = value.split(':').map((part) => Number(part) || 0);

  return (
    <div className={grow ? 'sched-picker sched-grow' : 'sched-picker'} ref={root}>
      <button
        type="button"
        className="sched-pill sched-time"
        aria-label="开始时间"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{`${pad(hour)}:${pad(minute)}`}</span>
        <ClockIcon size={15} />
      </button>
      {open && (
        <div className="sched-menu time-menu">
          <TimeColumn
            label="小时"
            values={HOURS}
            selected={hour}
            onSelect={(h) => onChange(`${pad(h)}:${pad(minute)}`)}
          />
          <TimeColumn
            label="分钟"
            values={MINUTES}
            selected={minute}
            onSelect={(m) => onChange(`${pad(hour)}:${pad(m)}`)}
          />
        </div>
      )}
    </div>
  );
}

// ── date ──

export function DatePicker({
  value,
  onChange,
  ariaLabel = '日期',
  placeholder = '选择日期',
  disabled = false,
  variant = 'schedule',
}: {
  /** `''` means no date chosen yet — the pill shows `placeholder`. */
  value: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  /** `field` fits a regular FieldRow; `schedule` is the pill in the time row. */
  variant?: 'schedule' | 'field';
}) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState(() => (value ? parseDay(value) : new Date()));
  const root = useRef<HTMLDivElement>(null);
  usePopoverDismiss(root, open, () => setOpen(false));

  useEffect(() => {
    if (open) setView(value ? parseDay(value) : new Date());
  }, [open, value]);

  useEffect(() => {
    if (disabled) setOpen(false);
  }, [disabled]);

  const today = dayText(new Date());
  const cells = monthCells(view);
  // Read as a calendar date, not the stored YYYY-MM-DD — the value is an
  // implementation detail and looks raw in every task/todo/note trigger.
  const picked = value ? parseDay(value) : null;
  const dateLabel = !picked
    ? placeholder
    : Number.isNaN(picked.getTime())
      ? value
      : `${formatDay(picked)} ${weekdayLabel(picked)}`;

  return (
    <div className={variant === 'field' ? 'sched-picker field-picker' : 'sched-picker'} ref={root}>
      <button
        type="button"
        className={variant === 'field' ? 'sched-pill sched-date field-date' : 'sched-pill sched-date'}
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{dateLabel}</span>
      </button>
      {open && !disabled && (
        <div className="sched-menu date-menu" role="dialog" aria-label="选择日期">
          <div className="date-hd">
            <button
              type="button"
              className="date-nav"
              aria-label="上个月"
              onClick={() => setView(new Date(view.getFullYear(), view.getMonth() - 1, 1))}
            >
              <Chevron dir="left" size={16} />
            </button>
            <span className="date-title">
              {view.getFullYear()}年{view.getMonth() + 1}月
            </span>
            <button
              type="button"
              className="date-nav"
              aria-label="下个月"
              onClick={() => setView(new Date(view.getFullYear(), view.getMonth() + 1, 1))}
            >
              <Chevron dir="right" size={16} />
            </button>
          </div>
          <div className="date-week">
            {WEEKDAYS.map((day) => (
              <span key={day} className="date-dow">
                {day}
              </span>
            ))}
          </div>
          <div className="date-grid">
            {cells.map((date) => {
              const key = dayText(date);
              return (
                <button
                  key={key}
                  type="button"
                  className="date-cell"
                  data-out={date.getMonth() !== view.getMonth()}
                  data-today={key === today}
                  data-sel={key === value}
                  aria-label={key}
                  aria-selected={key === value}
                  onClick={() => {
                    onChange(key);
                    setOpen(false);
                  }}
                >
                  {date.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ── hourly minute ──

export function MinutePicker({
  value,
  onChange,
}: {
  value: number;
  onChange: (minute: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const selectedRef = useRef<HTMLButtonElement>(null);
  usePopoverDismiss(root, open, () => setOpen(false));

  useEffect(() => {
    if (open) selectedRef.current?.scrollIntoView({ block: 'center', inline: 'nearest' });
  }, [open, value]);

  return (
    <div className="sched-picker" ref={root}>
      <button
        type="button"
        className="sched-pill sched-minute"
        aria-label="分钟"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{pad(value)}</span>
        <span className="sched-unit">分</span>
      </button>
      {open && (
        <div className="sched-menu minute-menu">
          <div className="time-list minute-list" role="listbox" aria-label="分钟">
            {MINUTES.map((minute) => (
              <button
                key={minute}
                ref={minute === value ? selectedRef : undefined}
                type="button"
                role="option"
                aria-selected={minute === value}
                className="sched-time-opt"
                data-on={minute === value}
                onClick={() => {
                  onChange(minute);
                  setOpen(false);
                }}
              >
                <span>{pad(minute)}</span>
                <Check selected={minute === value} />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
