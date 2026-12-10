/**
 * 「未排期」: the undated backlog, as data rather than as UI arithmetic.
 *
 * The point of the backlog is that things do not silently disappear just
 * because they have no day. Everything here is pure and takes `now`, so the
 * ordering and the age labels can be pinned in a test instead of clicked at.
 */
import type { ViewItem } from './view.js';
import { workspaceLabel } from './time.js';

export interface BacklogGroup {
  /** `''` for the global list, otherwise the workspace id. */
  key: string;
  label: string;
  /** True for the workspace the panel is currently serving. */
  current: boolean;
  items: ViewItem[];
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

/** Whole calendar days between `createdAt` and `now`; 0 for today or the future. */
export function backlogAgeDays(createdAt: string, now: Date): number {
  const then = new Date(createdAt);
  if (Number.isNaN(then.getTime())) return 0;
  return Math.max(0, Math.floor((startOfDay(now) - startOfDay(then)) / 86_400_000));
}

/** `今天放的` / `昨天放的` / `放了 3 天` / `放了 2 周` / `放了 3 个月`. */
export function backlogAgeLabel(createdAt: string, now: Date): string {
  const days = backlogAgeDays(createdAt, now);
  if (days === 0) return '今天放的';
  if (days === 1) return '昨天放的';
  if (days < 7) return `放了 ${days} 天`;
  if (days < 30) return `放了 ${Math.floor(days / 7)} 周`;
  return `放了 ${Math.floor(days / 30)} 个月`;
}

/**
 * Group the backlog by owner: current workspace first, other workspaces by
 * label, global last. Within a group, oldest first — the thing that has waited
 * longest is the one to look at.
 */
export function groupBacklog(items: ViewItem[], currentWorkspaceId: string | null): BacklogGroup[] {
  const groups = new Map<string, ViewItem[]>();
  for (const item of items) {
    const key = item.workspaceId ?? '';
    const list = groups.get(key);
    if (list) list.push(item);
    else groups.set(key, [item]);
  }

  const currentKey = currentWorkspaceId ?? '';
  const keys = [...groups.keys()].sort((a, b) => {
    if (a === '') return 1;
    if (b === '') return -1;
    if (a === currentKey && b !== currentKey) return -1;
    if (b === currentKey && a !== currentKey) return 1;
    return workspaceLabel(a).localeCompare(workspaceLabel(b)) || a.localeCompare(b);
  });

  return keys.map((key) => ({
    key,
    label: key ? workspaceLabel(key) : '全局',
    current: key !== '' && key === currentKey,
    items: [...groups.get(key)!].sort((a, b) =>
      a.createdAt === b.createdAt
        ? a.id.localeCompare(b.id)
        : a.createdAt < b.createdAt
          ? -1
          : 1,
    ),
  }));
}
