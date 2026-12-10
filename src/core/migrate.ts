/**
 * Bringing stored state up to the current schema.
 *
 * Runs on every load, but does nothing once `version` matches — the cost of
 * checking is a couple of property reads, and the alternative (a flag someone
 * has to remember to bump) is how stores drift.
 *
 * Two things changed in v2 and both had to be decided rather than computed:
 *
 * 1. Everything stored before v2 has NO workspace, because the plugin could not
 *    see one. Attributing it to "the workspace that was open at the time" would
 *    be inventing history, so it becomes **global** — visible in the 全部 view,
 *    assignable by the user, and never lost.
 * 2. `completedAt` used to be keyed by the occurrence alone. Every undated
 *    item's occurrence key is the constant `'once'`, so those entries collided.
 *    The old key cannot say WHICH item it belonged to; `completions` can, so
 *    the migration asks it and drops the ones nobody can claim.
 *
 * v3 turns each day's note from one-per-scope into a list. Each old note keeps
 * its scope, its text and its last-edit time (used as the creation time, since
 * that is the only timestamp the old shape had), so nothing is merged or lost.
 *
 * Pure and dependency-free, so every case below is pinned by a test rather
 * than discovered by a user.
 */
import type { DayNote, Item, RunRecord, TasksState } from './types.js';
import { completionKey } from './triggers.js';

export const STATE_VERSION = 3;

export function emptyState(): TasksState {
  return { version: STATE_VERSION, items: [], runs: [], notes: {}, completedAt: {} };
}

/** A pre-v3 note: the text lives directly on the value. */
interface LegacyNote {
  text: string;
  updatedAt?: string;
}

function isLegacyNote(value: unknown): value is LegacyNote {
  return Boolean(value) && typeof value === 'object' && typeof (value as LegacyNote).text === 'string';
}

const byCreatedAt = (a: DayNote, b: DayNote): number =>
  a.createdAt === b.createdAt ? a.id.localeCompare(b.id) : a.createdAt < b.createdAt ? -1 : 1;

/** v1 (`day → note`) and v2 (`day → scope → note`) both collapse to one entry. */
function legacyEntry(day: string, scope: string, value: unknown): DayNote | null {
  if (!isLegacyNote(value)) return null;
  if (!value.text.trim()) return null;
  const stamp = value.updatedAt || `${day}T00:00:00`;
  return {
    id: `legacy:${day}:${scope}`,
    workspaceId: scope || undefined,
    text: value.text,
    createdAt: stamp,
    updatedAt: stamp,
  };
}

/** Fill in anything a stored v3 entry is missing instead of dropping it. */
function normalizeEntry(day: string, value: unknown, index: number): DayNote | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Partial<DayNote>;
  const text = typeof raw.text === 'string' ? raw.text : '';
  if (!text.trim()) return null;
  const created =
    typeof raw.createdAt === 'string' && raw.createdAt
      ? raw.createdAt
      : typeof raw.updatedAt === 'string' && raw.updatedAt
        ? raw.updatedAt
        : `${day}T00:00:00`;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `legacy:${day}:${index}`,
    workspaceId: typeof raw.workspaceId === 'string' && raw.workspaceId ? raw.workspaceId : undefined,
    text,
    createdAt: created,
    updatedAt: typeof raw.updatedAt === 'string' && raw.updatedAt ? raw.updatedAt : created,
  };
}

export interface MigrationResult {
  state: TasksState;
  /** True when anything was rewritten, so the caller knows to persist. */
  changed: boolean;
}

export function migrateState(saved: unknown): MigrationResult {
  const raw = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const version = typeof raw.version === 'number' ? raw.version : 1;

  const items = Array.isArray(raw.items) ? (raw.items as Item[]) : [];
  const runs = Array.isArray(raw.runs) ? (raw.runs as RunRecord[]) : [];

  // ── notes: v1 `day → note`, v2 `day → scope → note`, v3 `day → note[]` ──
  const rawNotes =
    raw.notes && typeof raw.notes === 'object' ? (raw.notes as Record<string, unknown>) : {};
  const notes: Record<string, DayNote[]> = {};
  let changed = version !== STATE_VERSION;
  for (const [day, value] of Object.entries(rawNotes)) {
    let list: DayNote[] = [];
    if (Array.isArray(value)) {
      // Already v3 (or close enough): keep every entry, filling gaps.
      list = value
        .map((entry, index) => normalizeEntry(day, entry, index))
        .filter((entry): entry is DayNote => entry !== null);
    } else if (isLegacyNote(value)) {
      // v1: the text sat directly on the day, so it has no scope.
      const entry = legacyEntry(day, '', value);
      if (entry) list = [entry];
    } else if (value && typeof value === 'object') {
      // v2: one note per scope, keyed by workspace id ('' for global).
      list = Object.entries(value as Record<string, unknown>)
        .map(([scope, note]) => legacyEntry(day, scope, note))
        .filter((entry): entry is DayNote => entry !== null);
    }
    if (list.length) notes[day] = list.sort(byCreatedAt);
  }

  // ── completedAt: v1 `occurrenceKey`, v2 `itemId|occurrenceKey` ──
  const rawCompleted =
    raw.completedAt && typeof raw.completedAt === 'object'
      ? (raw.completedAt as Record<string, string>)
      : {};
  const completedAt =
    version < STATE_VERSION ? migrateCompletions(items, rawCompleted) : rawCompleted;

  const state: TasksState = {
    version: STATE_VERSION,
    items,
    runs,
    notes,
    completedAt,
    lastTickAt: typeof raw.lastTickAt === 'string' ? raw.lastTickAt : undefined,
  };
  return { state, changed };
}

/**
 * Re-key completion timestamps onto their item.
 *
 * `completions` on each item already says which occurrences were completed —
 * the old timestamp only adds *when*. So each old key is attributed to the one
 * item that claims it.
 *
 * Several claimants means the old data genuinely cannot say (two undated
 * to-dos both on `'once'`); those are dropped rather than guessed. That loses
 * only "this was finished on that day" from the day page — the item's done
 * state lives in `completions` and is untouched.
 */
export function migrateCompletions(
  items: Item[],
  old: Record<string, string>,
): Record<string, string> {
  const claimants = new Map<string, string[]>();
  for (const item of items) {
    for (const key of item.completions ?? []) {
      const list = claimants.get(key);
      if (list) list.push(item.id);
      else claimants.set(key, [item.id]);
    }
  }

  const next: Record<string, string> = {};
  for (const [key, at] of Object.entries(old)) {
    const owners = claimants.get(key);
    if (owners?.length === 1) next[completionKey(owners[0], key)] = at;
  }
  return next;
}
