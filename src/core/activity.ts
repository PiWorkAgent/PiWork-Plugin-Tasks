/**
 * The recent-activity feed behind 「查找」.
 *
 * Three kinds of events, one timeline:
 *
 * - a task run (the immutable execution record),
 * - a completion (from `completedAt`; un-ticking removes it),
 * - a note update (the last edit of a day's writing).
 *
 * It is deliberately not a full audit log: the plugin never stored every edit,
 * and inventing one now would mean a second source of truth. The run records
 * are the exception — they are append-only, which is why a missed firing stays
 * here even after the task is deleted.
 */
import type { DayNote, Item, RunRecord } from './types.js';

export type ActivityEntry =
  | { kind: 'run'; at: string; run: RunRecord }
  | {
      kind: 'completed';
      at: string;
      itemId: string;
      title: string;
      /** A timed item is a task; an undated or all-day one is a to-do. */
      hasTime: boolean;
      allDay: boolean;
    }
  | { kind: 'note'; at: string; day: string; scope: string; noteId: string; text: string };

/** Enough to fill the sheet many times over; keeps every view push cheap. */
const MAX_ENTRIES = 300;

export function buildActivity(
  items: Item[],
  runs: RunRecord[],
  notes: Record<string, DayNote[]>,
  completedAt: Record<string, string>,
): ActivityEntry[] {
  const byId = new Map(items.map((item) => [item.id, item]));
  const entries: ActivityEntry[] = [];

  for (const run of runs) {
    entries.push({ kind: 'run', at: run.firedAt ?? run.dueAt, run });
  }

  // `completedAt` is keyed `${itemId}|${occurrenceKey}`. A deleted item takes
  // its completion with it — there is no stored title to fall back to.
  for (const [key, at] of Object.entries(completedAt)) {
    const sep = key.indexOf('|');
    if (sep <= 0) continue;
    const item = byId.get(key.slice(0, sep));
    if (!item) continue;
    entries.push({
      kind: 'completed',
      at,
      itemId: item.id,
      title: item.title,
      hasTime: Boolean(item.start),
      allDay: Boolean(item.allDay),
    });
  }

  for (const [day, list] of Object.entries(notes)) {
    for (const note of list) {
      if (!note.text.trim() || !note.updatedAt) continue;
      entries.push({
        kind: 'note',
        at: note.updatedAt,
        day,
        scope: note.workspaceId ?? '',
        noteId: note.id,
        text: note.text,
      });
    }
  }

  entries.sort((a, b) => {
    const ta = Date.parse(a.at);
    const tb = Date.parse(b.at);
    if (Number.isFinite(ta) && Number.isFinite(tb) && ta !== tb) return tb - ta;
    // Stored timestamps are local ISO with the same offset, so lexical order
    // is a safe tiebreaker even if one of them is unreadable.
    return a.at < b.at ? 1 : -1;
  });

  return entries.slice(0, MAX_ENTRIES);
}
