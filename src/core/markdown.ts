/**
 * Flatten Markdown to the prose a reader would see.
 *
 * This is deliberately **not** a renderer and not a parser. It exists for two
 * jobs only: matching a search query against what the user actually wrote, and
 * showing a one-line snippet of a note in the activity feed. Neither should
 * leak `**`, `- [ ]` or a URL target into the UI.
 *
 * Notes are stored as Markdown, so the raw text stays untouched. Never feed
 * this output back into storage or into an agent tool — `day_read` returns the
 * original Markdown on purpose.
 *
 * Best-effort by design: fenced code keeps its contents, tables become their
 * cell text, images keep their alt text, and links keep their label. Anything
 * the regexes miss degrades to readable text rather than throwing.
 */

/** A task-list item line: indentation + marker + `[ ]` / `[x]` + text. */
const TASK_LINE = /^(\s*(?:[-*+]|\d+[.)])\s+\[)([ xX])(\])/;

/**
 * Line indexes of task-list items, in document order.
 *
 * The preview attaches this order to the checkboxes rendered by Marked, so the
 * nth checkbox toggles the nth task line. Fenced code is skipped because a
 * `- [ ]` inside it is code, not a task.
 */
export function taskLineIndexes(input: string): number[] {
  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  const indexes: number[] = [];
  let inFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    if (/^\s{0,3}(?:```|~~~)/.test(lines[i])) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (TASK_LINE.test(lines[i])) indexes.push(i);
  }
  return indexes;
}

/** Flip one task-list checkbox by source line index. */
export function toggleTaskAtLine(input: string, lineIndex: number): string {
  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  const line = lines[lineIndex];
  if (line === undefined || !TASK_LINE.test(line)) return input;
  lines[lineIndex] = line.replace(
    TASK_LINE,
    (_match, prefix: string, state: string, close: string) =>
      `${prefix}${state === ' ' ? 'x' : ' '}${close}`,
  );
  return lines.join('\n');
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  nbsp: ' ',
};

function decodeEntities(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name: string) => ENTITIES[name] ?? '');
}

/** A table separator row: `| --- | :---: |`. */
const TABLE_SEPARATOR = /^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/;
/** A table body/header row wrapped in pipes. */
const TABLE_ROW = /^\s*\|.*\|\s*$/;

function stripLine(line: string): string | null {
  // Reference definitions (`[label]: https://…`) are link plumbing, not prose.
  if (/^\s*\[[^\]]+\]:\s*\S+/.test(line)) return null;

  // Horizontal rules.
  if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) return null;

  if (TABLE_SEPARATOR.test(line)) return null;

  if (TABLE_ROW.test(line)) {
    return line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((cell) => cell.trim())
      .join(' ');
  }

  let out = line;
  // Blockquotes, including nested ones.
  out = out.replace(/^\s{0,3}(?:>\s?)+/, '');
  // ATX headings, including optional closing hashes.
  out = out.replace(/^\s{0,3}#{1,6}\s+/, '').replace(/\s+#{1,6}\s*$/, '');
  // Task list marker before the generic list marker, so `- [ ]` loses both.
  out = out.replace(/^\s*[-*+]\s+\[[ xX]\]\s+/, '');
  // Unordered and ordered list markers.
  out = out.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '');
  return out;
}

export function stripMarkdown(input: string): string {
  if (!input) return '';

  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  const kept: string[] = [];
  let inFence = false;

  for (const raw of lines) {
    // A fence opens or closes a code block; the fence line itself is syntax.
    if (/^\s{0,3}(?:```|~~~)[\w#+.-]*\s*$/.test(raw)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) {
      kept.push(raw);
      continue;
    }
    const stripped = stripLine(raw);
    if (stripped !== null) kept.push(stripped);
  }

  let text = kept.join(' ');

  // Script/style bodies are not prose and must not survive tag stripping.
  text = text.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');

  // Images before links: `![alt](url)` → alt.
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  // Inline links and reference links → label.
  text = text.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  text = text.replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1');

  // Inline code: drop the backticks, keep the code text.
  text = text.replace(/`([^`]+)`/g, '$1');

  // Emphasis markers. The lookarounds keep `snake_case` intact.
  text = text.replace(/(\*\*\*|___)(.+?)\1/g, '$2');
  text = text.replace(/(\*\*|__)(.+?)\1/g, '$2');
  text = text.replace(/(?<![A-Za-z0-9*])\*([^*\n]+)\*(?![A-Za-z0-9*])/g, '$1');
  text = text.replace(/(?<![A-Za-z0-9_])_([^_\n]+)_(?![A-Za-z0-9_])/g, '$1');
  text = text.replace(/~~(.+?)~~/g, '$1');

  // Remaining raw HTML tags.
  text = text.replace(/<\/?[a-zA-Z][^>]*>/g, ' ');

  // Markdown escapes.
  text = text.replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, '$1');

  text = decodeEntities(text);

  return text.replace(/\s+/g, ' ').trim();
}
