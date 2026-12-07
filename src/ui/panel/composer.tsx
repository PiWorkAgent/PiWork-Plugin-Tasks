/**
 * The create/edit sheet.
 *
 * The planner has three kinds of things, and this is the one place that makes
 * them: a 任务 (time + optional repeat/reminder/agent action), a 待办 (a
 * dated or undated thing to do), and a 笔记 (the day's Markdown text). They share a
 * sheet instead of three separate dialogs because the user's intent often
 * changes while typing — "remind me at 3" can become "actually just a todo".
 *
 * It is a dialog inside the panel's own view, not a window-level overlay: the
 * plugin page is one native pane, so `position: fixed` covers the pane and
 * nothing else. A centred dialog over another column would be painted under
 * that column's native view (see the root CLAUDE.md).
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DayNote, Trigger } from '../../core/types.js';
import type { ViewItem } from '../../core/view.js';
import { buildRRule, describeRepeat, parseRepeat, type RepeatKind } from '../../core/recur.js';
import { dayKey, dayStart, formatTime, toLocalIso, workspaceLabel } from '../../core/time.js';
import { BellIcon, CalendarIcon, CloseIcon, FolderIcon, SparkIcon } from './icons.js';
import { NoteEditor } from './note-editor.js';
import { DatePicker, MinutePicker, RepeatPicker, TimePicker } from './schedule-picker.js';

export type ComposerState =
  | { kind: 'new'; day: string }
  | { kind: 'item'; item: ViewItem; day: string }
  | { kind: 'note'; day: string; workspaceId: string };

type Mode = 'task' | 'todo' | 'note';

const MODES: Array<{ mode: Mode; label: string }> = [
  { mode: 'task', label: '任务' },
  { mode: 'todo', label: '待办' },
  { mode: 'note', label: '笔记' },
];

const DOW = ['日', '一', '二', '三', '四', '五', '六'];

/**
 * Only rules whose anchor date is something the user chooses show a date pill.
 * A daily/hourly/interval/weekly cadence is "just a time" (the start date is
 * implicit), while monthly/yearly/custom need the date to pin the anchor.
 */
const SHOWS_DATE: Record<RepeatKind, boolean> = {
  none: true,
  daily: false,
  weekly: false,
  monthly: true,
  yearly: true,
  hourly: false,
  minutely: false,
  custom: true,
};

const REMINDER_PRESETS: Array<{ label: string; value: number }> = [
  { label: '到点时', value: 0 },
  { label: '提前 5 分钟', value: -5 },
  { label: '提前 15 分钟', value: -15 },
  { label: '提前 30 分钟', value: -30 },
  { label: '提前 1 小时', value: -60 },
  { label: '提前 1 天', value: -1440 },
];
const PRESET_VALUES = new Set(REMINDER_PRESETS.map((p) => String(p.value)));

interface ItemDraft {
  title: string;
  note: string;
  workspaceId: string;
  date: string;
  time: string;
  /** Todo mode only: false creates an undated to-do. */
  hasDate: boolean;
  repeatKind: RepeatKind;
  /** For `minutely`: every N minutes. */
  repeatInterval: number;
  /** For `hourly`: minute of the hour. */
  repeatMinute: number;
  byDay: number[];
  rawRrule: string;
  reminder: number | null;
  agentPrompt: string;
  /** Preserves the offset of an existing agent trigger. */
  agentOffset: number;
  /** Triggers the simple form does not manage, kept so editing cannot drop them. */
  extraTriggers: Trigger[];
  notifyId?: string;
  agentId?: string;
}

let triggerSeq = 0;
function newTriggerId(): string {
  return `g${Date.now().toString(36)}${(triggerSeq++).toString(36)}`;
}

/**
 * The next half-hour mark at least 30 minutes away, on the selected day.
 *
 * A task created at 21:00 should not default to 09:00 today — that is already
 * in the past and its reminder can never fire. If the next mark crosses
 * midnight, the date moves with it.
 */
function defaultStart(day: string): { day: string; time: string } {
  const now = new Date();
  if (day !== dayKey(now)) return { day, time: '09:00' };
  const next = new Date(now.getTime() + 30 * 60_000);
  next.setSeconds(0, 0);
  next.setMinutes(Math.ceil(next.getMinutes() / 30) * 30);
  if (dayKey(next) !== day) return { day: dayKey(next), time: '09:00' };
  return { day, time: formatTime(next) };
}

function blankDraft(day: string, currentWorkspaceId: string | null): ItemDraft {
  const start = defaultStart(day);
  return {
    title: '',
    note: '',
    workspaceId: currentWorkspaceId ?? '',
    date: start.day,
    time: start.time,
    hasDate: true,
    repeatKind: 'none',
    repeatInterval: 30,
    repeatMinute: Number(start.time.slice(3, 5)) || 0,
    byDay: [dayStart(start.day).getDay()],
    rawRrule: '',
    reminder: null,
    agentPrompt: '',
    agentOffset: 0,
    extraTriggers: [],
  };
}

function draftFromItem(item: ViewItem): ItemDraft {
  const start = item.start ? new Date(item.start) : null;
  const spec = parseRepeat(item.rrule);
  const notify = item.triggers.find((t) => t.action.kind === 'notify');
  const agent = item.triggers.find((t) => t.action.kind === 'agent');
  const startTime = start ? formatTime(start) : '09:00';
  const repeatMinute = spec.minute ?? (start ? start.getMinutes() : Number(startTime.slice(3, 5)) || 0);
  return {
    title: item.title,
    note: item.note ?? '',
    workspaceId: item.workspaceId ?? '',
    date: start ? dayKey(start) : dayKey(new Date()),
    // An hourly rule's minute lives in the rule; keep the stored start on the
    // same minute so the first occurrence is not an hour away from the picker.
    time:
      spec.kind === 'hourly'
        ? `${startTime.slice(0, 2)}:${String(repeatMinute).padStart(2, '0')}`
        : startTime,
    hasDate: Boolean(start),
    repeatKind: spec.kind,
    repeatInterval: spec.interval ?? 30,
    repeatMinute,
    byDay: spec.byDay?.length ? spec.byDay : [start ? start.getDay() : new Date().getDay()],
    rawRrule: spec.raw ?? '',
    reminder: notify ? notify.offsetMinutes : null,
    agentPrompt: agent && agent.action.kind === 'agent' ? agent.action.prompt : '',
    agentOffset: agent?.offsetMinutes ?? 0,
    extraTriggers: item.triggers.filter((t) => t !== notify && t !== agent),
    notifyId: notify?.id,
    agentId: agent?.id,
  };
}

function initialMode(state: ComposerState): Mode {
  if (state.kind === 'note') return 'note';
  if (state.kind === 'new') return 'task';
  const { item } = state;
  if (item.start && !item.allDay) return 'task';
  // An all-day item with a rule or a trigger is a scheduled thing that happens
  // to fill the whole day. Editing it as a plain todo would silently drop both.
  if (item.rrule || item.triggers.length > 0) return 'task';
  return 'todo';
}

export function Composer({
  state,
  notes,
  workspaces,
  currentWorkspaceId,
  onClose,
  onSaveItem,
  onDeleteItem,
  onSaveNote,
  onRunNow,
}: {
  state: ComposerState;
  notes: Record<string, Record<string, DayNote>>;
  workspaces: string[];
  currentWorkspaceId: string | null;
  onClose: () => void;
  onSaveItem: (params: Record<string, unknown>) => Promise<void>;
  onDeleteItem?: (id: string) => Promise<void>;
  onSaveNote: (day: string, text: string, workspaceId: string) => Promise<void>;
  onRunNow?: (
    id: string,
    triggerId?: string,
  ) => Promise<{ ok: boolean; status: string; detail?: string }>;
}) {
  const item = state.kind === 'item' ? state.item : undefined;
  const agentTrigger = item?.triggers.find((t) => t.action.kind === 'agent' && t.enabled);
  const [mode, setMode] = useState<Mode>(() => initialMode(state));
  const [draft, setDraft] = useState<ItemDraft>(() =>
    item ? draftFromItem(item) : blankDraft(state.day, currentWorkspaceId),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [runBusy, setRunBusy] = useState(false);
  const [runMessage, setRunMessage] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [noteDay, setNoteDay] = useState(() =>
    state.kind === 'note' ? state.day : item?.start ? dayKey(new Date(item.start)) : state.day,
  );
  const [noteWorkspace, setNoteWorkspace] = useState(() =>
    state.kind === 'note'
      ? state.workspaceId
      : item?.workspaceId ?? currentWorkspaceId ?? '',
  );
  const [noteText, setNoteText] = useState(
    () => notes[noteDay]?.[noteWorkspace]?.text ?? '',
  );

  const [customReminder, setCustomReminder] = useState(
    () => draft.reminder !== null && !PRESET_VALUES.has(String(draft.reminder)),
  );
  /** The agent prompt is the substance of a task; let it take the room it needs. */
  const [agentExpanded, setAgentExpanded] = useState(false);
  const agentRef = useRef<HTMLTextAreaElement | null>(null);
  const noteVisited = useRef(state.kind === 'note');
  const noteLoaded = useRef<string | null>(null);

  const set = <K extends keyof ItemDraft>(key: K, value: ItemDraft[K]): void =>
    setDraft((d) => ({ ...d, [key]: value }));

  function chooseRepeat(kind: RepeatKind): void {
    setDraft((d) => {
      // A new cadence whose date pill is hidden starts today. An existing
      // item keeps its stored anchor date so editing the time does not drift
      // the series.
      const base =
        SHOWS_DATE[kind] || state.kind !== 'new' ? d : { ...d, date: dayKey(new Date()) };

      if (kind === 'hourly') {
        const minute = Number(base.time.split(':')[1]) || 0;
        return {
          ...base,
          repeatKind: kind,
          repeatMinute: minute,
          time: `${base.time.slice(0, 2)}:${String(minute).padStart(2, '0')}`,
        };
      }
      if (kind === 'minutely') {
        return { ...base, repeatKind: kind, repeatInterval: Math.max(1, base.repeatInterval || 30) };
      }
      return { ...base, repeatKind: kind };
    });
  }

  function chooseMinute(minute: number): void {
    setDraft((d) => ({
      ...d,
      repeatMinute: minute,
      // Keep the stored start on the chosen minute; the hour is preserved.
      time: `${d.time.slice(0, 2)}:${String(minute).padStart(2, '0')}`,
    }));
  }

  function chooseTime(next: string): void {
    setDraft((d) => ({
      ...d,
      time: next,
      ...(d.repeatKind === 'hourly'
        ? { repeatMinute: Number(next.split(':')[1]) || 0 }
        : {}),
    }));
  }

  const ownerOptions = useMemo(() => {
    const ids = new Set(workspaces);
    if (currentWorkspaceId) ids.add(currentWorkspaceId);
    if (draft.workspaceId) ids.add(draft.workspaceId);
    return [...ids].sort((a, b) => workspaceLabel(a).localeCompare(workspaceLabel(b)));
  }, [workspaces, currentWorkspaceId, draft.workspaceId]);

  const noteOwnerOptions = useMemo(() => {
    const ids = new Set(ownerOptions);
    if (noteWorkspace) ids.add(noteWorkspace);
    return [...ids].sort((a, b) => workspaceLabel(a).localeCompare(workspaceLabel(b)));
  }, [ownerOptions, noteWorkspace]);

  const rrule = useMemo(
    () =>
      buildRRule({
        kind: draft.repeatKind,
        byDay: draft.byDay,
        raw: draft.rawRrule,
        interval: draft.repeatInterval,
        minute: draft.repeatMinute,
      }),
    [draft.repeatKind, draft.byDay, draft.rawRrule, draft.repeatInterval, draft.repeatMinute],
  );

  // Load the stored note when the note target changes. Keyed by day+scope, and
  // skipped when the key is unchanged, so switching to another tab and back
  // does not overwrite what the user just typed.
  useEffect(() => {
    if (mode !== 'note') return;
    const key = `${noteDay}|${noteWorkspace}`;
    if (noteLoaded.current === key) return;
    noteLoaded.current = key;
    setNoteText(notes[noteDay]?.[noteWorkspace]?.text ?? '');
  }, [mode, noteDay, noteWorkspace, notes]);

  // Grow the agent box to fit what it holds. CSS caps the height (and lets it
  // scroll) — an unbounded box would push 保存 off the sheet; 「展开」 lifts the
  // cap for prompts long enough to need it.
  useEffect(() => {
    const el = agentRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${el.scrollHeight}px`;
  }, [draft.agentPrompt, mode]);

  function switchMode(next: Mode): void {
    setError(null);
    if (next === 'note' && !noteVisited.current) {
      setNoteDay(draft.date || dayKey(new Date()));
      setNoteWorkspace(draft.workspaceId || currentWorkspaceId || '');
      noteVisited.current = true;
    }
    if (mode === 'note' && next !== 'note') {
      // The note's date is the best guess for an item created from 笔记.
      setDraft((d) => ({ ...d, date: noteDay }));
    }
    setMode(next);
  }

  const reminderValue =
    draft.reminder === null ? 'off' : customReminder ? 'custom' : String(draft.reminder);

  const storedAgentPrompt =
    agentTrigger?.action.kind === 'agent' ? agentTrigger.action.prompt : '';
  // The stored prompt is what the backend has; a dirty prompt must be saved
  // first, or 「立即运行」 would quietly execute the previous instruction.
  const promptDirty = Boolean(item && agentTrigger && draft.agentPrompt !== storedAgentPrompt);

  async function runNow(): Promise<void> {
    if (!item || !agentTrigger || !onRunNow) return;
    setRunBusy(true);
    setRunMessage(null);
    try {
      const result = await onRunNow(item.id, agentTrigger.id);
      if (result.ok) {
        setRunMessage({ tone: 'ok', text: '已发送到对话，agent 正在执行。' });
      } else {
        setRunMessage({
          tone: 'err',
          text: result.detail ?? '没能送进对话，检查应用窗口是否打开。',
        });
      }
    } catch (err) {
      setRunMessage({ tone: 'err', text: err instanceof Error ? err.message : String(err) });
    } finally {
      setRunBusy(false);
    }
  }

  async function submit(): Promise<void> {
    setError(null);

    if (mode === 'note') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(noteDay)) {
        setError('选一个日期');
        return;
      }
      setBusy(true);
      try {
        await onSaveNote(noteDay, noteText, noteWorkspace);
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    const title = draft.title.trim();
    if (!title) {
      setError(mode === 'task' ? '给这个任务起个名字吧' : '给这件待办起个名字吧');
      return;
    }

    if (mode === 'task') {
      // A cadence whose date pill is hidden (daily / weekly / hourly /
      // interval) has no way to express a future start. Older items can still
      // carry one — e.g. a daily task created tomorrow — which would silently
      // exclude today. Lift that hidden future start to today on save; a series
      // that already started keeps its anchor so completions/history do not
      // move.
      const today = dayKey(new Date());
      const storedStartDay = item?.start ? dayKey(new Date(item.start)) : null;
      const startDay =
        item && !SHOWS_DATE[draft.repeatKind] && storedStartDay && storedStartDay > today
          ? today
          : draft.date;
      const startDate = new Date(`${startDay}T${draft.time || '00:00'}:00`);
      if (Number.isNaN(startDate.getTime())) {
        setError('日期或时间读不出来，检查一下');
        return;
      }
      if (rrule && !draft.time) {
        setError('要重复就得先有时间');
        return;
      }

      const triggers: Trigger[] = [];
      if (draft.reminder !== null) {
        triggers.push({
          id: draft.notifyId ?? newTriggerId(),
          offsetMinutes: draft.reminder,
          action: { kind: 'notify' },
          enabled: true,
        });
      }
      const prompt = draft.agentPrompt.trim();
      if (prompt) {
        triggers.push({
          id: draft.agentId ?? newTriggerId(),
          offsetMinutes: draft.agentOffset,
          action: { kind: 'agent', prompt },
          enabled: true,
        });
      }
      triggers.push(...draft.extraTriggers);

      setBusy(true);
      try {
        await onSaveItem({
          id: item?.id,
          title,
          note: draft.note.trim() || undefined,
          workspaceId: draft.workspaceId || null,
          start: toLocalIso(startDate),
          allDay: false,
          rrule: rrule ?? null,
          triggers,
        });
        onClose();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy(false);
      }
      return;
    }

    // todo
    const start = draft.hasDate ? new Date(`${draft.date}T00:00:00`) : null;
    if (start && Number.isNaN(start.getTime())) {
      setError('日期读不出来，检查一下');
      return;
    }
    setBusy(true);
    try {
      await onSaveItem({
        id: item?.id,
        title,
        note: draft.note.trim() || undefined,
        workspaceId: draft.workspaceId || null,
        start: start ? toLocalIso(start) : null,
        end: null,
        allDay: draft.hasDate ? true : undefined,
        rrule: null,
        triggers: [],
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const sheetTitle = mode === 'note' ? '笔记' : state.kind === 'item' ? '编辑' : '新建';
  const primaryLabel = busy
    ? '保存中…'
    : mode === 'note'
      ? '保存笔记'
      : state.kind === 'item'
        ? '保存'
        : mode === 'task'
          ? '创建任务'
          : '创建待办';

  return (
    <div className="mask" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={sheetTitle}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void submit();
        }}
      >
        <div className="sheet-hd">
          <span className="sheet-title">{sheetTitle}</span>
          <span className="grow" />
          <button className="icon-btn" onClick={onClose} aria-label="关闭" title="关闭">
            <CloseIcon />
          </button>
        </div>

        <div className="sheet-tabs" role="tablist" aria-label="新建类型">
          {MODES.map((m) => (
            <button
              key={m.mode}
              className="sheet-tab"
              data-on={mode === m.mode}
              role="tab"
              aria-selected={mode === m.mode}
              onClick={() => switchMode(m.mode)}
            >
              {m.label}
            </button>
          ))}
        </div>

        {error && <div className="err">{error}</div>}

        {mode === 'task' && (
          <>
            <input
              className="sheet-title-input"
              autoFocus
              aria-label="标题"
              value={draft.title}
              placeholder="想安排什么任务？"
              onChange={(e) => set('title', e.target.value)}
            />

            <div className="sched">
              <div className="sched-title">计划时间</div>
              <div className="sched-row">
                <RepeatPicker value={draft.repeatKind} onChange={chooseRepeat} />
                {SHOWS_DATE[draft.repeatKind] && (
                  <DatePicker value={draft.date} onChange={(next) => set('date', next)} />
                )}
                {draft.repeatKind === 'minutely' ? (
                  <>
                    <input
                      type="number"
                      className="sched-pill sched-number"
                      min={1}
                      max={1440}
                      aria-label="间隔分钟"
                      value={draft.repeatInterval}
                      onChange={(e) =>
                        set('repeatInterval', Math.max(1, Math.min(1440, Number(e.target.value) || 1)))
                      }
                    />
                    <span className="sched-unit">分</span>
                  </>
                ) : draft.repeatKind === 'hourly' ? (
                  <MinutePicker value={draft.repeatMinute} onChange={chooseMinute} />
                ) : (
                  <TimePicker
                    value={draft.time}
                    onChange={chooseTime}
                    grow={draft.repeatKind === 'daily' || draft.repeatKind === 'weekly'}
                  />
                )}
              </div>
            </div>

            {draft.repeatKind === 'weekly' && (
              <div className="chips sheet-chips">
                {DOW.map((d, i) => (
                  <button
                    key={d}
                    className="chip"
                    data-on={draft.byDay.includes(i)}
                    onClick={() =>
                      set(
                        'byDay',
                        draft.byDay.includes(i) ? draft.byDay.filter((x) => x !== i) : [...draft.byDay, i],
                      )
                    }
                  >
                    {d}
                  </button>
                ))}
              </div>
            )}
            {draft.repeatKind === 'custom' && (
              <input
                className="sheet-raw"
                value={draft.rawRrule}
                placeholder="FREQ=MONTHLY;BYDAY=-1FR"
                aria-label="自定义重复规则"
                onChange={(e) => set('rawRrule', e.target.value)}
              />
            )}
            {rrule && <div className="hint">当前：{describeRepeat(rrule)}</div>}

            <div className="fld-col agent-box" data-expanded={agentExpanded}>
              <label>
                <SparkIcon size={13} /> 让 agent 帮你做什么…
                <span className="fld-opt">可选</span>
                <span className="grow" />
                <button
                  type="button"
                  className="agent-expand"
                  onClick={() => setAgentExpanded((v) => !v)}
                  title={agentExpanded ? '恢复默认高度' : '把这一块放大，方便读完整段话'}
                >
                  {agentExpanded ? '收起' : '展开'}
                </button>
              </label>
              <textarea
                ref={agentRef}
                className="sheet-agent-prompt"
                value={draft.agentPrompt}
                aria-label="到点让 agent 做什么"
                placeholder="请输入，例如：看 GitHub Trending 并总结今天的项目"
                onChange={(e) => set('agentPrompt', e.target.value)}
              />
              <div className="hint">留空就是普通提醒；写了内容，到点会把它发给你。</div>
              {promptDirty && (
                <div className="hint">提示词有未保存的修改，先保存再「立即运行」。</div>
              )}
            </div>

            <FieldRow icon={<BellIcon />}>
              <span className="fld-label">提醒</span>
              <select
                value={reminderValue}
                aria-label="提醒"
                onChange={(e) => {
                  const v = e.target.value;
                  if (v === 'off') {
                    setCustomReminder(false);
                    set('reminder', null);
                  } else if (v === 'custom') {
                    setCustomReminder(true);
                    set('reminder', draft.reminder ?? -15);
                  } else {
                    setCustomReminder(false);
                    set('reminder', Number(v));
                  }
                }}
              >
                <option value="off">不提醒</option>
                {REMINDER_PRESETS.map((p) => (
                  <option key={p.value} value={String(p.value)}>
                    {p.label}
                  </option>
                ))}
                <option value="custom">自定义…</option>
              </select>
              {customReminder && (
                <input
                  type="number"
                  className="fld-num"
                  min={0}
                  value={Math.abs(draft.reminder ?? 15)}
                  aria-label="提前多少分钟"
                  onChange={(e) => set('reminder', -Math.abs(Number(e.target.value) || 0))}
                />
              )}
            </FieldRow>

            <FieldRow icon={<FolderIcon />}>
              <span className="fld-label">所属</span>
              <select
                value={draft.workspaceId}
                aria-label="所属项目"
                onChange={(e) => set('workspaceId', e.target.value)}
              >
                <option value="">全局（不属于任何项目）</option>
                {ownerOptions.map((id) => (
                  <option key={id} value={id}>
                    {workspaceLabel(id)}
                    {id === currentWorkspaceId ? '（当前工作区）' : ''}
                  </option>
                ))}
              </select>
            </FieldRow>

            <div className="fld-col item-detail">
              <label>
                详情
                <span className="fld-opt">支持 Markdown · 可写子事项</span>
              </label>
              <NoteEditor
                compact
                value={draft.note}
                onChange={(next) => set('note', next)}
                ariaLabel="详情"
                placeholder="写子事项、清单、链接…支持 Markdown"
              />
            </div>
          </>
        )}

        {mode === 'todo' && (
          <>
            <input
              className="sheet-title-input"
              autoFocus
              aria-label="标题"
              value={draft.title}
              placeholder="要做什么？"
              onChange={(e) => set('title', e.target.value)}
            />

            <FieldRow icon={<CalendarIcon />}>
              <span className="fld-label">日期</span>
              <DatePicker
                variant="field"
                value={draft.date}
                disabled={!draft.hasDate}
                onChange={(next) => set('date', next)}
              />
              <button
                className="chip"
                data-on={!draft.hasDate}
                onClick={() => set('hasDate', !draft.hasDate)}
              >
                无日期
              </button>
            </FieldRow>

            <FieldRow icon={<FolderIcon />}>
              <span className="fld-label">所属</span>
              <select
                value={draft.workspaceId}
                aria-label="所属项目"
                onChange={(e) => set('workspaceId', e.target.value)}
              >
                <option value="">全局（不属于任何项目）</option>
                {ownerOptions.map((id) => (
                  <option key={id} value={id}>
                    {workspaceLabel(id)}
                    {id === currentWorkspaceId ? '（当前工作区）' : ''}
                  </option>
                ))}
              </select>
            </FieldRow>

            <div className="fld-col item-detail">
              <label>
                详情
                <span className="fld-opt">支持 Markdown · 可写子事项</span>
              </label>
              <NoteEditor
                compact
                value={draft.note}
                onChange={(next) => set('note', next)}
                ariaLabel="详情"
                placeholder="写子事项、清单、链接…支持 Markdown"
              />
            </div>
          </>
        )}

        {mode === 'note' && (
          <>
            <FieldRow icon={<CalendarIcon />}>
              <DatePicker
                variant="field"
                value={noteDay}
                onChange={setNoteDay}
                ariaLabel="笔记日期"
              />
            </FieldRow>
            <FieldRow icon={<FolderIcon />}>
              <span className="fld-label">所属</span>
              <select
                value={noteWorkspace}
                aria-label="笔记所属项目"
                onChange={(e) => setNoteWorkspace(e.target.value)}
              >
                <option value="">全局（不属于任何项目）</option>
                {noteOwnerOptions.map((id) => (
                  <option key={id} value={id}>
                    {workspaceLabel(id)}
                    {id === currentWorkspaceId ? '（当前工作区）' : ''}
                  </option>
                ))}
              </select>
            </FieldRow>
            <NoteEditor value={noteText} onChange={setNoteText} ariaLabel="笔记内容" />
            <div className="hint">
              按天保存，支持 Markdown（标题、列表、任务清单、链接、代码），原样存为纯文本。对 agent
              说「把今天整理一下」，它也会写在这里。
            </div>
          </>
        )}

        {runMessage && (
          <div className={runMessage.tone === 'ok' ? 'hint' : 'err'}>{runMessage.text}</div>
        )}

        <div className="sheet-actions">
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <span className="grow" />
          {item && agentTrigger && mode === 'task' && onRunNow && (
            <button
              className="btn"
              disabled={busy || runBusy || promptDirty}
              title={
                promptDirty
                  ? '先保存提示词修改，再立即运行'
                  : '立即让 agent 执行一次，不影响下一次定时'
              }
              onClick={() => void runNow()}
            >
              {runBusy ? '运行中…' : '立即运行'}
            </button>
          )}
          {item && onDeleteItem && mode !== 'note' && (
            <button className="btn danger" onClick={() => setConfirmDelete(true)}>
              删除
            </button>
          )}
          <button className="btn primary" disabled={busy} onClick={() => void submit()}>
            {primaryLabel}
          </button>
        </div>

        {confirmDelete && item && onDeleteItem && (
          <Confirm
            title="删除这件事项？"
            body={`「${item.title}」会被删掉。已经跑过的任务运行记录会保留。`}
            confirmLabel="删除"
            onCancel={() => setConfirmDelete(false)}
            onConfirm={() => {
              setConfirmDelete(false);
              setBusy(true);
              void onDeleteItem(item.id)
                .then(onClose)
                .catch((err: unknown) => setError(err instanceof Error ? err.message : String(err)))
                .finally(() => setBusy(false));
            }}
          />
        )}
      </div>
    </div>
  );
}

function FieldRow({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="fld">
      <span className="fld-ico">{icon}</span>
      {children}
    </div>
  );
}

export function Confirm({
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="mask" onClick={onCancel}>
      <div className="dialog" onClick={(e) => e.stopPropagation()}>
        <h3>{title}</h3>
        <p>{body}</p>
        <div className="acts">
          <button className="btn" onClick={onCancel}>
            取消
          </button>
          <button className="btn danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
