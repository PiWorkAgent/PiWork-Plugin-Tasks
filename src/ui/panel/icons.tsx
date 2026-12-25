/**
 * The panel's icons.
 *
 * Inline SVGs rather than a font or emoji: a glyph depends on whichever font
 * the host machine resolves, and an emoji changes shape on every OS release.
 * Every icon is stroked with `currentColor`, so it follows the theme.
 */
import type { CSSProperties, ReactNode } from 'react';

function Svg({
  children,
  size = 16,
  style,
}: {
  children: ReactNode;
  size?: number;
  style?: CSSProperties;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      aria-hidden="true"
      style={style}
    >
      {children}
    </svg>
  );
}

const stroke = {
  stroke: 'currentColor',
  strokeWidth: 1.7,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
};

export function Chevron({ dir, size = 16 }: { dir: 'left' | 'right' | 'down' | 'up'; size?: number }) {
  const rotate = dir === 'left' ? 90 : dir === 'right' ? -90 : dir === 'up' ? 180 : 0;
  return (
    <Svg size={size} style={rotate ? { transform: `rotate(${rotate}deg)` } : undefined}>
      <path d="M6 9l6 6 6-6" {...stroke} />
    </Svg>
  );
}

export function PlusIcon({ size = 18 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 5v14M5 12h14" {...stroke} strokeWidth={1.9} />
    </Svg>
  );
}

export function CloseIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M6 6l12 12M18 6L6 18" {...stroke} />
    </Svg>
  );
}

export function CalendarIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="3.5" y="5.5" width="17" height="15" rx="3" {...stroke} />
      <path d="M3.5 10h17M8 3.5v4M16 3.5v4" {...stroke} />
    </Svg>
  );
}

export function ClockIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <circle cx="12" cy="12" r="8.5" {...stroke} />
      <path d="M12 7.5V12l3 2" {...stroke} />
    </Svg>
  );
}

export function RepeatIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M6.5 8.5h10.5l-2.2-2.2M17.5 15.5H7l2.2 2.2" {...stroke} />
    </Svg>
  );
}

export function BellIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M18 16H6c1.2-1.2 1.5-3 1.5-5a4.5 4.5 0 1 1 9 0c0 2 .3 3.8 1.5 5Z" {...stroke} />
      <path d="M10 19a2 2 0 0 0 4 0" {...stroke} />
    </Svg>
  );
}

export function FolderIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M3.5 7a2 2 0 0 1 2-2h4l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2Z" {...stroke} />
    </Svg>
  );
}

export function NoteIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M6.5 3.5h8L19 8v12.5H6.5z" {...stroke} />
      <path d="M14 3.7V8.5h4.7M9.5 12.5h6M9.5 16h4" {...stroke} />
    </Svg>
  );
}

export function ListIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M9 7h11M9 12h11M9 17h11" {...stroke} />
      <path d="M4.5 7l1.5 1.5L8 6" {...stroke} />
      <path d="M4.5 12l1.5 1.5L8 11M4.5 17l1.5 1.5L8 16" {...stroke} />
    </Svg>
  );
}

export function SparkIcon({ size = 14 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M12 3.5l1.6 4.9 4.9 1.6-4.9 1.6L12 16.5l-1.6-4.9-4.9-1.6 4.9-1.6z" {...stroke} />
    </Svg>
  );
}

export function HistoryIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M4 12a8 8 0 1 0 2.4-5.7" {...stroke} />
      <path d="M4 4.5V9h4.5M12 8v4.5l3 1.8" {...stroke} />
    </Svg>
  );
}

export function CheckIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M5 12.5l4.2 4.2L19 7" {...stroke} />
    </Svg>
  );
}

export function CheckSquareIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="4" y="4" width="16" height="16" rx="3.5" {...stroke} />
      <path d="M8 12.2l2.7 2.7 5.3-5.6" {...stroke} />
    </Svg>
  );
}

export function EyeIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6S2.5 12 2.5 12Z" {...stroke} />
      <circle cx="12" cy="12" r="3" {...stroke} />
    </Svg>
  );
}

export function PencilIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10L4 20Z" {...stroke} />
      <path d="M13.5 6.5l3 3" {...stroke} />
    </Svg>
  );
}

export function SearchIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <circle cx="11" cy="11" r="6.5" {...stroke} />
      <path d="M16 16l4.5 4.5" {...stroke} />
    </Svg>
  );
}

/** The six-dot grip: a section header is draggable, and this is its handle. */
export function GripIcon({ size = 14 }: { size?: number }) {
  return (
    <Svg size={size}>
      {[6, 12, 18].map((cy) => (
        <g key={cy}>
          <circle cx="9" cy={cy} r="1.35" fill="currentColor" />
          <circle cx="15" cy={cy} r="1.35" fill="currentColor" />
        </g>
      ))}
    </Svg>
  );
}

export function PauseIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <rect x="6.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="13.5" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function PlayIcon({ size = 16 }: { size?: number }) {
  return (
    <Svg size={size}>
      <path d="M7 4.8v14.4l12-7.2L7 4.8Z" fill="currentColor" stroke="none" />
    </Svg>
  );
}
