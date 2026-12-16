/**
 * Text transformations behind the note toolbar.
 *
 * The editor is a plain `<textarea>`: no contenteditable, no editor library.
 * A toolbar button therefore has to do one thing — rewrite the string and say
 * where the selection should be afterwards. Keeping that as pure functions
 * means the fiddly parts (multi-line prefixes, toggling a format off, keeping
 * the caret in the right place) are pinned by tests instead of by clicking.
 *
 * All offsets are UTF-16 string indices, exactly like `selectionStart`/`End`.
 */

export interface EditResult {
  value: string;
  start: number;
  end: number;
}

function clamp(value: string, start: number, end: number): [number, number] {
  const s = Math.max(0, Math.min(start, value.length));
  const e = Math.max(s, Math.min(end, value.length));
  return [s, e];
}

/** The lines touched by a selection. A selection ending at a newline excludes the next line. */
function lineRange(value: string, start: number, end: number) {
  const [s, e] = clamp(value, start, end);
  const firstStart = value.lastIndexOf('\n', s - 1) + 1;
  const probe = e > s ? e - 1 : e;
  const newline = value.indexOf('\n', probe);
  return {
    firstStart,
    lastEnd: newline === -1 ? value.length : newline,
    selectionStart: s,
    selectionEnd: e,
  };
}

function applyLineTransform(
  value: string,
  start: number,
  end: number,
  transform: (lines: string[]) => string[],
): EditResult {
  const { firstStart, lastEnd, selectionStart, selectionEnd } = lineRange(value, start, end);
  const block = value.slice(firstStart, lastEnd);
  const lines = block.split('\n');
  const nextLines = transform(lines);
  const nextBlock = nextLines.join('\n');
  const valueOut = value.slice(0, firstStart) + nextBlock + value.slice(lastEnd);

  const firstDelta = nextLines.length > 0 ? nextLines[0].length - lines[0].length : 0;
  const totalDelta = nextBlock.length - block.length;
  // Never let a shrinking prefix push the caret before the start of its line.
  const newStart = Math.max(firstStart, selectionStart + firstDelta);
  const newEnd =
    selectionEnd === selectionStart ? newStart : Math.max(newStart, selectionEnd + totalDelta);
  return { value: valueOut, start: newStart, end: newEnd };
}

function splitIndent(line: string): [string, string] {
  const indent = /^\s*/.exec(line)?.[0] ?? '';
  return [indent, line.slice(indent.length)];
}

const TASK_PREFIX = /^[-*+]\s+\[[ xX]\]\s+/;
const LIST_PREFIX = /^(?:[-*+]|\d+[.)])\s+/;

/** Remove any list-ish marker (task, bullet or ordered) from the line body. */
function stripListMarker(body: string): string {
  return body.replace(TASK_PREFIX, '').replace(LIST_PREFIX, '');
}

function nonEmpty(lines: string[]): string[] {
  return lines.filter((line) => line.trim().length > 0);
}

// ── inline ──

export function wrapInline(
  value: string,
  start: number,
  end: number,
  marker: string,
  placeholder: string,
): EditResult {
  const [s, e] = clamp(value, start, end);

  // Markers already hugging the selection: remove them.
  if (
    s >= marker.length &&
    value.slice(s - marker.length, s) === marker &&
    value.slice(e, e + marker.length) === marker
  ) {
    return {
      value: value.slice(0, s - marker.length) + value.slice(s, e) + value.slice(e + marker.length),
      start: s - marker.length,
      end: e - marker.length,
    };
  }

  // Markers inside the selection (the user selected them too): remove them.
  if (
    e - s >= marker.length * 2 &&
    value.slice(s, s + marker.length) === marker &&
    value.slice(e - marker.length, e) === marker
  ) {
    return {
      value: value.slice(0, s) + value.slice(s + marker.length, e - marker.length) + value.slice(e),
      start: s,
      end: e - marker.length * 2,
    };
  }

  const wrapped = marker + value.slice(s, e) + marker;
  const valueOut = value.slice(0, s) + wrapped + value.slice(e);

  if (s === e) {
    return {
      value: value.slice(0, s) + marker + placeholder + marker + value.slice(s),
      start: s + marker.length,
      end: s + marker.length + placeholder.length,
    };
  }
  return { value: valueOut, start: s + marker.length, end: e + marker.length };
}

// ── block formats ──

export function toggleHeading(value: string, start: number, end: number, level: 2 | 3): EditResult {
  const target = '#'.repeat(level) + ' ';
  const targetPrefix = new RegExp(`^\\s{0,3}${'#'.repeat(level)}\\s+`);

  return applyLineTransform(value, start, end, (lines) => {
    const filled = nonEmpty(lines);
    const allTarget = filled.length > 0 && filled.every((line) => targetPrefix.test(line));
    // A blank line still takes the marker: the caret usually sits on a fresh
    // line (or an empty editor) when a format button is clicked, and doing
    // nothing there reads as a broken button.
    if (filled.length === 0) {
      return lines.map((line, index) =>
        index === 0 ? splitIndent(line)[0] + target : line,
      );
    }

    return lines.map((line) => {
      if (!line.trim()) return line;
      const [indent, body] = splitIndent(line);
      if (allTarget) {
        const rest = body.replace(new RegExp(`^${'#'.repeat(level)}\\s+`), '');
        return indent + rest;
      }
      return indent + target + body.replace(/^#{1,6}\s+/, '');
    });
  });
}

function toggleList(
  value: string,
  start: number,
  end: number,
  isAlready: (body: string) => boolean,
  makePrefix: (index: number) => string,
): EditResult {
  return applyLineTransform(value, start, end, (lines) => {
    const filled = nonEmpty(lines);
    const allAlready = filled.length > 0 && filled.every((line) => isAlready(splitIndent(line)[1]));
    // A blank line still takes the marker (see toggleHeading) — ordering from
    // an empty editor must start item 1, not do nothing.
    if (filled.length === 0) {
      return lines.map((line, index) =>
        index === 0 ? splitIndent(line)[0] + makePrefix(1) : line,
      );
    }
    let n = 0;
    return lines.map((line) => {
      if (!line.trim()) return line;
      const [indent, body] = splitIndent(line);
      if (allAlready) return indent + stripListMarker(body);
      n += 1;
      return indent + makePrefix(n) + stripListMarker(body);
    });
  });
}

export function toggleBulletList(value: string, start: number, end: number): EditResult {
  return toggleList(
    value,
    start,
    end,
    (body) => /^[-*+]\s+/.test(body) && !TASK_PREFIX.test(body),
    () => '- ',
  );
}

export function toggleOrderedList(value: string, start: number, end: number): EditResult {
  return toggleList(
    value,
    start,
    end,
    (body) => /^\d+[.)]\s+/.test(body),
    (n) => `${n}. `,
  );
}

export function toggleTaskList(value: string, start: number, end: number): EditResult {
  return toggleList(
    value,
    start,
    end,
    (body) => TASK_PREFIX.test(body),
    () => '- [ ] ',
  );
}

export function toggleBlockquote(value: string, start: number, end: number): EditResult {
  return applyLineTransform(value, start, end, (lines) => {
    const filled = nonEmpty(lines);
    const allQuoted = filled.length > 0 && filled.every((line) => /^\s*>/.test(line));
    // A blank line still takes the marker (see toggleHeading).
    if (filled.length === 0) {
      return lines.map((line, index) =>
        index === 0 ? splitIndent(line)[0] + '> ' : line,
      );
    }
    return lines.map((line) => {
      if (!line.trim()) return line;
      const [indent, body] = splitIndent(line);
      if (allQuoted) return indent + body.replace(/^>\s?/, '');
      return indent + '> ' + body;
    });
  });
}

// ── inserts ──

export function insertLink(value: string, start: number, end: number): EditResult {
  const [s, e] = clamp(value, start, end);
  const label = s === e ? '链接' : value.slice(s, e);
  const before = value.slice(0, s);
  const after = value.slice(e);
  const url = 'https://';
  const inserted = `[${label}](${url})`;
  // `[` + label + `](` = label.length + 3 characters before the URL.
  return {
    value: before + inserted + after,
    start: s + label.length + 3,
    end: s + label.length + 3 + url.length,
  };
}

/**
 * Insert the current wall-clock time, e.g. `21:35 `.
 *
 * Notes are one page per day, so the date would be redundant; a bare `HH:MM`
 * is the natural way to start a log line. If the caret sits directly after
 * text, a space is added first so the timestamp does not glue itself on.
 */
export function insertTimestamp(
  value: string,
  start: number,
  end: number,
  now: Date = new Date(),
): EditResult {
  const [s, e] = clamp(value, start, end);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const prefix = s > 0 && !/[\s\n]/.test(value[s - 1]) ? ' ' : '';
  const inserted = `${prefix}${hh}:${mm} `;
  return {
    value: value.slice(0, s) + inserted + value.slice(e),
    start: s + inserted.length,
    end: s + inserted.length,
  };
}

/**
 * A line's list/quote marker: what to keep on the next line, and how much of
 * the line the marker occupies. Matched longest-first so a task item (`- [ ] `)
 * is not mistaken for a plain bullet.
 */
function lineMarker(line: string): { prefix: string; next: string } | null {
  let m = /^(\s*)([-*+])\s+\[[ xX]\]\s+/.exec(line);
  if (m) return { prefix: m[0], next: `${m[1]}${m[2]} [ ] ` };
  m = /^(\s*)(\d+)([.)])\s+/.exec(line);
  if (m) return { prefix: m[0], next: `${m[1]}${Number(m[2]) + 1}${m[3]} ` };
  m = /^(\s*)([-*+])\s+/.exec(line);
  if (m) return { prefix: m[0], next: `${m[1]}${m[2]} ` };
  m = /^(\s*)(>)\s?/.exec(line);
  if (m) return { prefix: m[0], next: `${m[1]}> ` };
  return null;
}

/**
 * Enter inside a list or quote, the way every text editor behaves: continue
 * with the next marker (ordered items increment, tasks start unchecked), and on
 * an empty item drop the marker instead of adding another one — that is how
 * the user leaves the list. Returns null when Enter should do its normal job
 * (plain text, a selection, or soft line break).
 */
export function continueList(value: string, start: number, end: number): EditResult | null {
  const [s, e] = clamp(value, start, end);
  if (s !== e) return null;

  const lineStart = value.lastIndexOf('\n', s - 1) + 1;
  const newline = value.indexOf('\n', s);
  const lineEnd = newline === -1 ? value.length : newline;
  const line = value.slice(lineStart, lineEnd);
  const marker = lineMarker(line);
  if (!marker) return null;
  // The caret must sit after the marker; Enter in the middle of "1." is just a
  // line split.
  if (s < lineStart + marker.prefix.length) return null;

  if (line.slice(marker.prefix.length).trim() === '') {
    // Empty item: remove the marker and keep the caret on that now-blank line.
    return {
      value: value.slice(0, lineStart) + value.slice(lineEnd),
      start: lineStart,
      end: lineStart,
    };
  }

  const inserted = `\n${marker.next}`;
  return {
    value: value.slice(0, s) + inserted + value.slice(s),
    start: s + inserted.length,
    end: s + inserted.length,
  };
}

export function insertCode(value: string, start: number, end: number): EditResult {
  const [s, e] = clamp(value, start, end);

  // No selection: insert an empty fenced block with the caret inside it.
  if (s === e) {
    const fence = '```\n\n```';
    return {
      value: value.slice(0, s) + fence + value.slice(s),
      start: s + 4,
      end: s + 4,
    };
  }

  const selected = value.slice(s, e);
  // A multi-line selection (or one already containing a fence) becomes a block.
  if (selected.includes('\n') || selected.includes('```')) {
    const fence = '```';
    const inserted = `${fence}\n${selected}\n${fence}`;
    return {
      value: value.slice(0, s) + inserted + value.slice(e),
      start: s + fence.length + 1,
      end: s + fence.length + 1 + selected.length,
    };
  }

  // Single-line selection: inline code.
  return wrapInline(value, s, e, '`', '代码');
}
