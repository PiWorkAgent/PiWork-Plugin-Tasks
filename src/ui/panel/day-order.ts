/**
 * Day-page layout preferences.
 *
 * Two things live here: the order of the three blocks (任务 / 待办 / 笔记) and
 * the manual order of rows inside 任务 / 待办 for a given day. Both are view
 * preferences, not planner data, so they stay in the panel's own origin
 * (`localStorage`) instead of the backend's `tasks` state — the agent never
 * needs them and they should not ride along with a schema migration.
 *
 * Rows are keyed by `${itemId}|${occurrenceKey}`: stable across re-renders and
 * title edits, and distinct for two occurrences of the same repeating item on
 * one day. Keys that no longer exist are simply ignored, and anything not yet
 * in a stored order keeps its default position (after the ordered rows).
 */
export type DaySectionKey = 'schedule' | 'todo' | 'note';
export type DayListKey = 'schedule' | 'todo';

export type ItemOrdersByDay = Record<string, Partial<Record<DayListKey, string[]>>>;

export const DEFAULT_SECTION_ORDER: DaySectionKey[] = ['schedule', 'todo', 'note'];

const SECTION_ORDER_KEY = 'pi.tasks.day.sections.v1';
const ITEM_ORDER_KEY = 'pi.tasks.day.items.v1';

const SECTION_KEYS: readonly DaySectionKey[] = ['schedule', 'todo', 'note'];

function read(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // A locked-down or full storage only costs the remembered order.
  }
}

export function loadSectionOrder(): DaySectionKey[] {
  const raw = read(SECTION_ORDER_KEY);
  if (Array.isArray(raw)) {
    const seen = new Set<DaySectionKey>();
    for (const value of raw) {
      if (SECTION_KEYS.includes(value as DaySectionKey)) seen.add(value as DaySectionKey);
    }
    // A stored list from an older/newer build may miss a block or name one that
    // no longer exists; keep the known order and append whatever is missing.
    const order = [...seen];
    for (const key of DEFAULT_SECTION_ORDER) if (!seen.has(key)) order.push(key);
    return order;
  }
  return [...DEFAULT_SECTION_ORDER];
}

export function saveSectionOrder(order: DaySectionKey[]): void {
  write(SECTION_ORDER_KEY, order);
}

function cleanOrders(raw: unknown): ItemOrdersByDay {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: ItemOrdersByDay = {};
  for (const [day, lists] of Object.entries(raw as Record<string, unknown>)) {
    if (!lists || typeof lists !== 'object' || Array.isArray(lists)) continue;
    const entry: Partial<Record<DayListKey, string[]>> = {};
    for (const list of ['schedule', 'todo'] as const) {
      const keys = (lists as Record<string, unknown>)[list];
      if (Array.isArray(keys)) entry[list] = keys.filter((k): k is string => typeof k === 'string');
    }
    if (Object.keys(entry).length) result[day] = entry;
  }
  return result;
}

export function loadItemOrders(): ItemOrdersByDay {
  return cleanOrders(read(ITEM_ORDER_KEY));
}

export function saveItemOrder(day: string, list: DayListKey, keys: string[]): void {
  const all = loadItemOrders();
  all[day] = { ...(all[day] ?? {}), [list]: keys };
  write(ITEM_ORDER_KEY, all);
}

/** Reorder occurrences to follow `order`, leaving unlisted ones in their default place. */
export function applyItemOrder<T extends { itemId: string; key: string }>(
  list: T[],
  order: string[] | undefined,
): T[] {
  if (!order?.length) return list;
  const rank = new Map(order.map((key, index) => [key, index]));
  return list
    .map((entry, index) => ({ entry, index }))
    .sort((a, b) => {
      const ra = rank.get(`${a.entry.itemId}|${a.entry.key}`) ?? Infinity;
      const rb = rank.get(`${b.entry.itemId}|${b.entry.key}`) ?? Infinity;
      return ra === rb ? a.index - b.index : ra - rb;
    })
    .map(({ entry }) => entry);
}
