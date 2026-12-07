/**
 * The create/edit sheet.
 *
 * The planner has three kinds of things, and this is the one place that makes
 * them: a 任务 (time + optional repeat/reminder/agent action), a 待办 (a
 * dated or undated thing to do), and a 记录 (the day's free text). They share a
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
import {
  BellIcon,
  CalendarIcon,
  CloseIcon,
  FolderIcon,
  RepeatIcon,
  SparkIcon,
} from './icons.js';

export type ComposerState =
  | { kind: 'new'; day: string }
  | { kind: 'item'; item: ViewItem; day: string }
  | { kind: 'note'; day: string; workspaceId: string };

type Mode = 'task' | 'todo' | 'note';

const MODES: Array<{ mode: Mode; label: string }> = [
  { mode: 'task', label: '任务' },
  { mode: 'todo', label: '待办' },
  { mode: 'note', label: '记录' },
];

const REPEAT_KINDS: Array<{ kind: RepeatKind; label: string }> = [
  { kind: 'none', label: '不重复' },
  { kind: 'daily', label: '每天' },
  { kind: 'weekly', label: '每周' },
  { kind: 'monthly', label: '每月' },
  { kind: 'yearly', label: '每年' },
  { kind: 'custom', label: '自定义' },
];

const DOW = ['日', '一', '二', '三', '四', '五', '六'];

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
  return {
    title: item.title,
    note: item.note ?? '',
    workspaceId: item.workspaceId ?? '',
    date: start ? dayKey(start) : dayKey(new Date()),
    time: start ? formatTime(start) : '09:00',
    hasDate: Boolean(start),
    repeatKind: spec.kind,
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
  onSaveItem: (params: Record<string, unknown>) => Promise<string>;
  onDeleteItem?: (id: string) => Promise<void>;
  onSaveNote: (day: string, text: string, workspaceId: string) => Promise<void>;
  /** Run a saved task's actions now, keeping its schedule — see 「立即执行」. */
  onRunNow?: (id: string) => Promise<void>;
}) {
  const item = state.kind === 'item' ? state.item : undefined;
  const [mode, setMode] = useState<Mode>(() => initialMode(state));
  const [draft, setDraft] = useState<ItemDraft>(() =>
    item ? draftFromItem(item) : blankDraft(state.day, currentWorkspaceId),
  );
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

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
    () => buildRRule({ kind: draft.repeatKind, byDay: draft.byDay, raw: draft.rawRrule }),
    [draft.repeatKind, draft.byDay, draft.rawRrule],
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
      // The note's date is the best guess for an item created from 记录.
      setDraft((d) => ({ ...d, date: noteDay }));
    }
    setMode(next);
  }

  const reminderValue =
    draft.reminder === null ? 'off' : customReminder ? 'custom' : String(draft.reminder);

  /**
   * Validate the task form and turn it into `item.save` params.
   *
   * Shared by 保存 and 立即执行: the latter saves first, so what runs is what
   * the user is looking at, not the version stored before their last edits.
   */
  function taskParams(): Record<string, unknown> | null {
    const title = draft.title.trim();
    if (!title) {
      setError('给这个任务起个名字吧');
      return null;
    }
    const startDate = new Date(`${draft.date}T${draft.time || '00:00'}:00`);
    if (Number.isNaN(startDate.getTime())) {
      setError('日期或时间读不出来，检查一下');
      return null;
    }
    if (rrule && !draft.time) {
      setError('要重复就得先有时间');
      return null;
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

    return {
      id: item?.id,
      title,
      // No `note` for tasks: the prompt is the one long field, and an omitted
      // note keeps whatever a legacy task already stored instead of clearing it.
      workspaceId: draft.workspaceId || null,
      start: toLocalIso(startDate),
      allDay: false,
      rrule: rrule ?? null,
      triggers,
    };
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
      const params = taskParams();
      if (!params) return;
      setBusy(true);
      try {
        await onSaveItem(params);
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

  /** Save what is on screen, then run the task's actions immediately. */
  async function runNow(): Promise<void> {
    if (!onRunNow) return;
    setError(null);
    const params = taskParams();
    if (!params) return;
    setBusy(true);
    try {
      const id = await onSaveItem(params);
      await onRunNow(id);
      // The result is reported in the panel's banner; staying in the sheet
      // would hide it behind the sheet's own mask.
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const canRunNow =
    Boolean(onRunNow && item) &&
    mode === 'task' &&
    (draft.reminder !== null || draft.agentPrompt.trim() !== '' || draft.extraTriggers.length > 0);

  const sheetTitle = mode === 'note' ? '记录' : state.kind === 'item' ? '编辑' : '新建';
  const primaryLabel = busy
    ? '保存中…'
    : mode === 'note'
      ? '保存记录'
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

            <FieldRow icon={<CalendarIcon />}>
              <input
                type="date"
                value={draft.date}
                aria-label="日期"
                onChange={(e) => set('date', e.target.value)}
              />
              <input
                type="time"
                value={draft.time}
                aria-label="开始时间"
                onChange={(e) => set('time', e.target.value)}
              />
            </FieldRow>

            <FieldRow icon={<RepeatIcon />}>
              <span className="fld-label">重复</span>
              <select
                value={draft.repeatKind}
                aria-label="重复"
                onChange={(e) => set('repeatKind', e.target.value as RepeatKind)}
              >
                {REPEAT_KINDS.map((r) => (
                  <option key={r.kind} value={r.kind}>
                    {r.label}
                  </option>
                ))}
              </select>
            </FieldRow>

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

            <div className="fld-col agent-box" data-expanded={agentExpanded}>
              <label>
                <SparkIcon size={13} /> 到点让 agent 做什么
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
                value={draft.agentPrompt}
                aria-label="到点让 agent 做什么"
                placeholder="例如：总结昨天的提交，或者提醒我写周报"
                onChange={(e) => set('agentPrompt', e.target.value)}
              />
              <div className="hint">留空就是普通提醒；写了内容，到点会把它发给你。</div>
            </div>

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
              <input
                type="date"
                value={draft.date}
                disabled={!draft.hasDate}
                aria-label="日期"
                onChange={(e) => set('date', e.target.value)}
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

            <div className="fld-col">
              <label>备注</label>
              <textarea
                value={draft.note}
                aria-label="备注"
                placeholder="可选"
                onChange={(e) => set('note', e.target.value)}
              />
            </div>
          </>
        )}

        {mode === 'note' && (
          <>
            <FieldRow icon={<CalendarIcon />}>
              <input
                type="date"
                value={noteDay}
                aria-label="记录日期"
                onChange={(e) => setNoteDay(e.target.value)}
              />
            </FieldRow>
            <FieldRow icon={<FolderIcon />}>
              <span className="fld-label">所属</span>
              <select
                value={noteWorkspace}
                aria-label="记录所属项目"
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
            <textarea
              className="sheet-note"
              autoFocus
              aria-label="记录内容"
              value={noteText}
              placeholder="今天做了什么？有什么感想？"
              onChange={(e) => setNoteText(e.target.value)}
            />
            <div className="hint">
              按天保存。对 agent 说「把今天整理一下」，它也会写在这里。
            </div>
          </>
        )}

        <div className="sheet-actions">
          <button className="btn" onClick={onClose}>
            取消
          </button>
          <span className="grow" />
          {canRunNow && (
            <button
              className="btn"
              disabled={busy}
              title="按上面的设置立刻执行一次，不影响下次到点触发"
              onClick={() => void runNow()}
            >
              立即执行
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
