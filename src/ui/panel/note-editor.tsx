/**
 * The daily note editor: a textarea with a Markdown toolbar and a preview.
 *
 * Deliberately not a contenteditable/WYSIWYG surface. A plain textarea keeps
 * CJK input, undo and paste working exactly as the OS expects, and the stored
 * value stays the Markdown the agent reads. The toolbar only rewrites the
 * string and reports where the selection should land — see markdown-editor.ts.
 *
 * Undo/redo is the panel's own history (note-history.ts), not the browser's:
 * React writes the value for toolbar edits, which the native undo stack does
 * not record.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import type { EditResult } from './markdown-editor.js';
import {
  continueList,
  insertCode,
  insertLink,
  insertTimestamp,
  toggleBlockquote,
  toggleBulletList,
  toggleHeading,
  toggleOrderedList,
  toggleTaskList,
  wrapInline,
} from './markdown-editor.js';
import {
  canRedo,
  canUndo,
  initHistory,
  record,
  redo,
  undo,
  type History,
} from './note-history.js';
import { Markdown } from './markdown.js';
import { ClockIcon, EyeIcon, PencilIcon } from './icons.js';

type Op = (value: string, start: number, end: number) => EditResult;

interface Tool {
  key: string;
  label: ReactNode;
  title: string;
  op: Op;
}

const BOLD: Op = (v, s, e) => wrapInline(v, s, e, '**', '粗体');
const ITALIC: Op = (v, s, e) => wrapInline(v, s, e, '*', '斜体');

const TOOLS: Array<Tool | 'sep'> = [
  { key: 'h2', label: 'H2', title: '二级标题', op: (v, s, e) => toggleHeading(v, s, e, 2) },
  { key: 'h3', label: 'H3', title: '三级标题', op: (v, s, e) => toggleHeading(v, s, e, 3) },
  'sep',
  { key: 'bold', label: 'B', title: '粗体（⌘/Ctrl+B）', op: BOLD },
  { key: 'italic', label: 'I', title: '斜体（⌘/Ctrl+I）', op: ITALIC },
  'sep',
  { key: 'ul', label: '•', title: '无序列表', op: toggleBulletList },
  { key: 'ol', label: '1.', title: '有序列表', op: toggleOrderedList },
  { key: 'task', label: '☐', title: '任务清单', op: toggleTaskList },
  'sep',
  { key: 'link', label: '🔗', title: '链接（⌘/Ctrl+K）', op: insertLink },
  { key: 'quote', label: '❝', title: '引用', op: toggleBlockquote },
  { key: 'code', label: '</>', title: '代码', op: insertCode },
  'sep',
  {
    key: 'time',
    label: <ClockIcon size={14} />,
    title: '插入当前时间',
    op: (v, s, e) => insertTimestamp(v, s, e),
  },
];

export function NoteEditor({
  value,
  onChange,
  ariaLabel = '笔记内容',
  placeholder = '今天做了什么？有什么感想？支持 Markdown',
  compact = false,
}: {
  value: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
  placeholder?: string;
  /** Shorter editor used for item details inside a field card. */
  compact?: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pendingSelection = useRef<{ start: number; end: number } | null>(null);
  const lastSelection = useRef<{ start: number; end: number } | null>(null);
  const restoreFromPreview = useRef(false);
  const [preview, setPreview] = useState(false);
  const [history, setHistory] = useState<History>(() =>
    initHistory({ value, start: 0, end: 0 }),
  );

  /**
   * An outside value change — the agent writing the same day, or a switch to
   * another day/workspace — starts a new history. Our own edits update the
   * history in the same React batch, so they never take this path.
   */
  useEffect(() => {
    setHistory((current) =>
      current.items[current.index]?.value === value
        ? current
        : initHistory({ value, start: value.length, end: value.length }),
    );
  }, [value]);

  useLayoutEffect(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    if (pendingSelection.current) {
      const { start, end } = pendingSelection.current;
      pendingSelection.current = null;
      textarea.focus();
      textarea.setSelectionRange(start, end);
      return;
    }
    // Coming back from preview: the textarea remounted, so give it back the
    // selection it had when the preview was opened. Ordinary typing never
    // takes this path — otherwise the caret would jump on every keystroke.
    if (restoreFromPreview.current) {
      restoreFromPreview.current = false;
      const selection = lastSelection.current;
      textarea.focus();
      if (selection) textarea.setSelectionRange(selection.start, selection.end);
    }
  }, [value, preview]);

  function rememberSelection(): void {
    const textarea = textareaRef.current;
    if (!textarea) return;
    lastSelection.current = { start: textarea.selectionStart, end: textarea.selectionEnd };
  }

  /**
   * Replace the whole value (a preview task checkbox). It is its own undo step:
   * the user is changing the document from the rendered view, not typing.
   */
  function applyText(next: string): void {
    if (next === value) return;
    const selection = lastSelection.current ?? { start: 0, end: 0 };
    setHistory((current) =>
      record(
        current,
        { value: next, start: selection.start, end: selection.end },
        { coalesce: false, now: Date.now() },
      ),
    );
    onChange(next);
  }

  function commit(result: EditResult): void {
    setHistory((current) =>
      record(
        current,
        { value: result.value, start: result.start, end: result.end },
        { coalesce: false, now: Date.now() },
      ),
    );
    pendingSelection.current = { start: result.start, end: result.end };
    onChange(result.value);
  }

  function apply(op: Op): void {
    const textarea = textareaRef.current;
    const start = textarea?.selectionStart ?? value.length;
    const end = textarea?.selectionEnd ?? start;
    const result = op(value, start, end);
    if (result.value === value) {
      textarea?.focus();
      textarea?.setSelectionRange(result.start, result.end);
      return;
    }
    commit(result);
  }

  function undoNow(): void {
    const step = undo(history);
    if (!step) return;
    setHistory(step.history);
    pendingSelection.current = { start: step.snapshot.start, end: step.snapshot.end };
    onChange(step.snapshot.value);
  }

  function redoNow(): void {
    const step = redo(history);
    if (!step) return;
    setHistory(step.history);
    pendingSelection.current = { start: step.snapshot.start, end: step.snapshot.end };
    onChange(step.snapshot.value);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLTextAreaElement>): void {
    // Never fight the IME: while composing, Enter and Cmd/Ctrl combos belong
    // to input.
    if (event.nativeEvent.isComposing || event.key === 'Process') return;

    // Enter in a list/quote continues the marker (1. → 2., - → -, - [ ] → - [ ]).
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.altKey
    ) {
      const textarea = event.currentTarget;
      const result = continueList(value, textarea.selectionStart, textarea.selectionEnd);
      if (result) {
        event.preventDefault();
        commit(result);
      }
      return;
    }

    if (!(event.metaKey || event.ctrlKey) || event.altKey) return;

    const key = event.key.toLowerCase();
    if (key === 'z') {
      event.preventDefault();
      if (event.shiftKey) redoNow();
      else undoNow();
      return;
    }
    // Windows convention; harmless on macOS because Ctrl+Y is not bound there.
    if (key === 'y' && !event.shiftKey) {
      event.preventDefault();
      redoNow();
      return;
    }
    if (key === 'b') {
      event.preventDefault();
      apply(BOLD);
    } else if (key === 'i') {
      event.preventDefault();
      apply(ITALIC);
    } else if (key === 'k') {
      event.preventDefault();
      apply(insertLink);
    }
  }

  return (
    <div className={compact ? 'md-editor md-compact' : 'md-editor'}>
      <div className="md-toolbar">
        <div className="md-tools" role="toolbar" aria-label="笔记格式">
          <button
            type="button"
            className="md-tool-btn"
            title="撤销（⌘/Ctrl+Z）"
            aria-label="撤销"
            disabled={!canUndo(history)}
            onClick={undoNow}
          >
            ↶
          </button>
          <button
            type="button"
            className="md-tool-btn"
            title="重做（⌘/Ctrl+Shift+Z）"
            aria-label="重做"
            disabled={!canRedo(history)}
            onClick={redoNow}
          >
            ↷
          </button>
          <span className="md-tool-sep" />

          {TOOLS.map((tool, index) =>
            tool === 'sep' ? (
              <span key={`sep-${index}`} className="md-tool-sep" />
            ) : (
              <button
                key={tool.key}
                type="button"
                className="md-tool-btn"
                title={tool.title}
                aria-label={tool.title}
                disabled={preview}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => apply(tool.op)}
              >
                {tool.label}
              </button>
            ),
          )}
        </div>
        <button
          type="button"
          className="md-tool-btn md-mode-toggle"
          title={preview ? '返回编写' : '预览'}
          aria-label={preview ? '返回编写' : '预览'}
          aria-pressed={preview}
          onClick={() => {
            if (preview) {
              // Returning from preview remounts the textarea; restore the
              // selection it had before the switch.
              restoreFromPreview.current = true;
              setPreview(false);
            } else {
              setPreview(true);
            }
          }}
        >
          {preview ? <PencilIcon size={15} /> : <EyeIcon size={15} />}
        </button>
      </div>

      {preview ? (
        <div className="md-preview">
          <Markdown text={value || '*还没有内容*'} onTaskToggle={applyText} />
        </div>
      ) : (
        <textarea
          ref={textareaRef}
          className="sheet-note"
          autoFocus
          aria-label={ariaLabel}
          value={value}
          placeholder={placeholder}
          onChange={(event) => {
            const next = event.target.value;
            setHistory((current) =>
              record(
                current,
                {
                  value: next,
                  start: event.target.selectionStart,
                  end: event.target.selectionEnd,
                },
                { coalesce: true, now: Date.now() },
              ),
            );
            onChange(next);
          }}
          onSelect={rememberSelection}
          onKeyUp={rememberSelection}
          onClick={rememberSelection}
          onKeyDown={onKeyDown}
        />
      )}
    </div>
  );
}
