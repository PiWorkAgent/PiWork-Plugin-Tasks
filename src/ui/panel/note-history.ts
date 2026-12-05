/**
 * Undo/redo for the note editor.
 *
 * The textarea is controlled and the toolbar rewrites `value` from React, so
 * the browser's native undo stack cannot see toolbar edits. This is a small,
 * explicit history instead. It is scoped to one open editor: the composer
 * remounts the note target, and an external value change (the agent writing the
 * same day) resets it rather than letting undo walk into someone else's text.
 *
 * Typing is coalesced: the first keystroke of a burst pushes a snapshot, later
 * keystrokes within `COALESCE_MS` replace it. Undo therefore goes back to
 * before the burst, not character by character. Toolbar edits always push.
 */

export interface Snapshot {
  value: string;
  start: number;
  end: number;
}

export interface History {
  items: Snapshot[];
  index: number;
  /** When the last snapshot was taken; 0 means "do not coalesce the next one". */
  lastAt: number;
}

export const COALESCE_MS = 500;
const LIMIT = 100;

export function initHistory(snapshot: Snapshot): History {
  return { items: [snapshot], index: 0, lastAt: 0 };
}

export function currentSnapshot(history: History): Snapshot {
  return history.items[history.index];
}

export function canUndo(history: History): boolean {
  return history.index > 0;
}

export function canRedo(history: History): boolean {
  return history.index < history.items.length - 1;
}

/**
 * Record a new state. `coalesce` is only true for typing; toolbar operations
 * pass false so they are always their own undo step.
 */
export function record(
  history: History,
  snapshot: Snapshot,
  options: { coalesce: boolean; now: number },
): History {
  if (history.items[history.index]?.value === snapshot.value) return history;

  // A burst of typing: fold it into the snapshot the burst already created.
  // The first keystroke after load/toolbar/undo has `lastAt === 0`, so it
  // pushes instead of overwriting the state the user wants to undo back to.
  if (
    options.coalesce &&
    history.lastAt > 0 &&
    options.now - history.lastAt < COALESCE_MS &&
    history.index === history.items.length - 1 &&
    history.index > 0
  ) {
    const items = history.items.slice();
    items[history.index] = snapshot;
    return { items, index: history.index, lastAt: options.now };
  }

  const items = history.items.slice(0, history.index + 1);
  items.push(snapshot);
  const trimmed = items.length > LIMIT ? items.slice(items.length - LIMIT) : items;
  return {
    items: trimmed,
    index: trimmed.length - 1,
    // Toolbar edits end the current typing burst.
    lastAt: options.coalesce ? options.now : 0,
  };
}

/** Move one step back. Returns null at the oldest state. */
export function undo(history: History): { history: History; snapshot: Snapshot } | null {
  if (!canUndo(history)) return null;
  const index = history.index - 1;
  return {
    history: { ...history, index, lastAt: 0 },
    snapshot: history.items[index],
  };
}

/** Move one step forward. Returns null at the newest state. */
export function redo(history: History): { history: History; snapshot: Snapshot } | null {
  if (!canRedo(history)) return null;
  const index = history.index + 1;
  return {
    history: { ...history, index, lastAt: 0 },
    snapshot: history.items[index],
  };
}
