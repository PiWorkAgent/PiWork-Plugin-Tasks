/**
 * 「未排期」: every undated item, in one place.
 *
 * The day page only carries a one-line entry to this sheet. That is the whole
 * design: the backlog used to be repeated under every date, which made it both
 * hard to find (it was always the last thing) and hard to ignore (it was on
 * every page). Here it has a name, a count, and the one action it needs —
 * putting an item on a day.
 *
 * Completed rows are collapsed by default: ticking an undated item off is an
 * exit, not a tombstone that stays at the bottom of the list forever. The
 * completion itself is still recorded and still shows up in 今天's done log.
 */
import { useEffect, useMemo, useState } from 'react';
import type { ViewItem } from '../../core/view.js';
import { backlogAgeLabel, groupBacklog } from '../../core/backlog.js';
import { addDays, dayKey, dayStart } from '../../core/time.js';
import { stripMarkdown } from '../../core/markdown.js';
import { CloseIcon, ListIcon } from './icons.js';

export function InboxSheet({
  items,
  currentWorkspaceId,
  onClose,
  onSchedule,
  onToggle,
  onOpenItem,
}: {
  /** Every undated item the panel knows about, done ones included. */
  items: ViewItem[];
  currentWorkspaceId: string | null;
  onClose: () => void;
  onSchedule: (item: ViewItem, day: string) => void;
  onToggle: (item: ViewItem) => void;
  onOpenItem: (item: ViewItem) => void;
}) {
  const [showDone, setShowDone] = useState(false);
  const now = new Date();
  const today = dayKey(now);
  const tomorrow = dayKey(addDays(dayStart(today), 1));

  const open = useMemo(() => items.filter((i) => !i.done), [items]);
  const done = useMemo(() => items.filter((i) => i.done), [items]);
  const groups = useMemo(() => groupBacklog(open, currentWorkspaceId), [open, currentWorkspaceId]);
  const doneGroups = useMemo(() => groupBacklog(done, currentWorkspaceId), [done, currentWorkspaceId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="mask" onClick={onClose}>
      <div
        className="sheet inbox-sheet"
        role="dialog"
        aria-modal="true"
        aria-label="未排期"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-hd">
          <ListIcon size={16} />
          <span className="sheet-title">未排期</span>
          <span className="inbox-count">{open.length}</span>
          <span className="grow" />
          <button className="icon-btn" onClick={onClose} aria-label="关闭" title="关闭">
            <CloseIcon />
          </button>
        </div>

        <p className="inbox-hint">
          没有日子的事先放在这里。点「今天」「明天」或选个日期，它就排进那一天。
        </p>

        <div className="inbox-body">
          {open.length === 0 ? (
            <div className="search-hint">没有未排期的事项。</div>
          ) : (
            groups.map((group) => (
              <div key={group.key || '__global'} className="inbox-group">
                <div className="inbox-group-hd">
                  <span>{group.label}</span>
                  {group.current && <span className="inbox-current">当前</span>}
                  <span className="inbox-group-n">{group.items.length}</span>
                </div>
                {group.items.map((item) => (
                  <BacklogRow
                    key={item.id}
                    item={item}
                    now={now}
                    today={today}
                    tomorrow={tomorrow}
                    onSchedule={onSchedule}
                    onToggle={onToggle}
                    onOpen={onOpenItem}
                  />
                ))}
              </div>
            ))
          )}

          {done.length > 0 && (
            <>
              <button
                className="inbox-done-toggle"
                aria-expanded={showDone}
                onClick={() => setShowDone((v) => !v)}
              >
                {showDone ? '隐藏已完成' : '显示已完成'} <span>{done.length}</span>
              </button>
              {showDone &&
                doneGroups.map((group) => (
                  <div key={`done-${group.key || '__global'}`} className="inbox-group">
                    <div className="inbox-group-hd">
                      <span>{group.label}</span>
                      {group.current && <span className="inbox-current">当前</span>}
                      <span className="inbox-group-n">{group.items.length}</span>
                    </div>
                    {group.items.map((item) => (
                      <BacklogRow
                        key={item.id}
                        item={item}
                        now={now}
                        today={today}
                        tomorrow={tomorrow}
                        onSchedule={onSchedule}
                        onToggle={onToggle}
                        onOpen={onOpenItem}
                      />
                    ))}
                  </div>
                ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function BacklogRow({
  item,
  now,
  today,
  tomorrow,
  onSchedule,
  onToggle,
  onOpen,
}: {
  item: ViewItem;
  now: Date;
  today: string;
  tomorrow: string;
  onSchedule: (item: ViewItem, day: string) => void;
  onToggle: (item: ViewItem) => void;
  onOpen: (item: ViewItem) => void;
}) {
  return (
    <div className="inbox-row" data-done={item.done}>
      <button
        className="tick"
        data-done={item.done}
        onClick={() => onToggle(item)}
        title={item.done ? '标记为未完成' : '标记完成'}
        aria-label={item.done ? `把「${item.title}」标记为未完成` : `把「${item.title}」标记完成`}
      >
        ✓
      </button>
      <button className="inbox-main" onClick={() => onOpen(item)}>
        <span className="inbox-title" data-done={item.done}>
          {item.title}
        </span>
        <span className="inbox-meta">
          <span>{backlogAgeLabel(item.createdAt, now)}</span>
          {item.note && <span className="inbox-note">{stripMarkdown(item.note)}</span>}
        </span>
      </button>
      {!item.done && (
        <div className="inbox-acts">
          <button className="inbox-act" onClick={() => onSchedule(item, today)}>
            今天
          </button>
          <button className="inbox-act" onClick={() => onSchedule(item, tomorrow)}>
            明天
          </button>
          <button className="inbox-act" onClick={() => onOpen(item)} title="打开事项，自己选日期">
            选日期
          </button>
        </div>
      )}
    </div>
  );
}
