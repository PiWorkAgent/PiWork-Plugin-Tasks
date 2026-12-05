/**
 * Read-only Markdown rendering for day notes.
 *
 * Notes are stored as Markdown text; this is the one place it becomes HTML.
 * Two boundaries matter:
 *
 * - marked parses GFM (task lists included) with `breaks: true`, because a
 *   plain-text daily note uses single newlines and they must survive.
 * - DOMPurify sanitises with an explicit allowlist. Raw HTML is allowed to
 *   pass through marked, so this is the only XSS boundary.
 *
 * Images are deliberately excluded: a note is stored locally, and an
 * `![](https://…)` should not turn opening a day page into a network request.
 * Links survive only when they are absolute http(s); the host's plugin view
 * intercepts navigation and opens them with `shell.openExternal`.
 */
import { useMemo, useRef } from 'react';
import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { taskLineIndexes, toggleTaskAtLine } from '../../core/markdown.js';

const ALLOWED_TAGS = [
  'p',
  'br',
  'hr',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'strong',
  'b',
  'em',
  'i',
  'del',
  's',
  'code',
  'pre',
  'blockquote',
  'ul',
  'ol',
  'li',
  'a',
  'input',
  // Tables are not offered by the toolbar, but an agent may write one; render
  // it read-only instead of mangling the rows into a paragraph.
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
];

const ALLOWED_ATTR = [
  'href',
  'title',
  'type',
  'checked',
  'disabled',
  'start',
  'align',
  'colspan',
  'rowspan',
];

let configured = false;

function configure(): void {
  if (configured) return;
  configured = true;

  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    const el = node as Element;

    if (el.tagName === 'INPUT') {
      if ((el.getAttribute('type') ?? '').toLowerCase() !== 'checkbox') {
        el.remove();
        return;
      }
      // Task-list boxes are display-only until toggling them can be written
      // back into the Markdown.
      el.setAttribute('disabled', '');
      return;
    }

    if (el.tagName === 'A') {
      const href = el.getAttribute('href') ?? '';
      try {
        const url = new URL(href, window.location.href);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('scheme');
        el.setAttribute('href', url.href);
        el.setAttribute('target', '_blank');
        el.setAttribute('rel', 'noopener noreferrer');
      } catch {
        // Relative or unsupported targets stay as plain text, not links.
        el.removeAttribute('href');
        el.removeAttribute('target');
        el.removeAttribute('rel');
      }
    }
  });
}

export function renderMarkdown(
  text: string,
  options: { interactive?: boolean } = {},
): string {
  configure();
  const html = marked.parse(text, { async: false, gfm: true, breaks: true }) as string;
  const sanitized = DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
  });
  if (!options.interactive) return sanitized;

  // The preview wants clickable task boxes. Marked emits them disabled; enable
  // only as many as there are task-list lines in the source, so a raw-HTML
  // checkbox pasted into the note cannot masquerade as one.
  const doc = new DOMParser().parseFromString(sanitized, 'text/html');
  const boxes = [...doc.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')];
  const taskCount = taskLineIndexes(text).length;
  boxes.forEach((box, index) => {
    if (index < taskCount) box.removeAttribute('disabled');
    else box.setAttribute('disabled', '');
  });
  return doc.body.innerHTML;
}

export function Markdown({
  text,
  className,
  onTaskToggle,
}: {
  text: string;
  className?: string;
  /** Makes task-list checkboxes clickable and returns the rewritten Markdown. */
  onTaskToggle?: (next: string) => void;
}) {
  const interactive = Boolean(onTaskToggle);
  const html = useMemo(() => renderMarkdown(text, { interactive }), [text, interactive]);
  const callback = useRef(onTaskToggle);
  callback.current = onTaskToggle;

  return (
    <div
      className={className ? `md ${className}` : 'md'}
      dangerouslySetInnerHTML={{ __html: html }}
      onClick={(event) => {
        const toggle = callback.current;
        if (!toggle) return;
        const target = event.target;
        if (!(target instanceof HTMLInputElement) || target.type !== 'checkbox') return;
        // Let the source string drive the state, not the browser's transient
        // checkbox value.
        event.preventDefault();
        const boxes = Array.from(
          event.currentTarget.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'),
        );
        const index = boxes.indexOf(target);
        const lines = taskLineIndexes(text);
        if (index < 0 || index >= lines.length) return;
        toggle(toggleTaskAtLine(text, lines[index]));
      }}
    />
  );
}
