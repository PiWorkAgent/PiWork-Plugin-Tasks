/**
 * Panel styles, injected at boot.
 *
 * Injected from here rather than linked as a stylesheet because the build emits
 * a single JS bundle with no CSS loader — and rather than written into
 * `index.html`, which would put the layout a long way from the components that
 * depend on it.
 *
 * Colours are the host's own theme tokens, which the shell streams into every
 * plugin panel as Tailwind-style HSL components (see THEME_VARS in
 * `panel-relay.tsx`, applied inline on <html> by the injected SDK). Components
 * are not colours, so every colour usage must wrap them in hsl() — a bare
 * `var(--x)` goes invalid once the tokens arrive. The `:root` values below are
 * component fallbacks for the moment before that arrives — without them the
 * first paint is transparent-on-transparent.
 */
export const CSS = `
:root {
  --background: 222 19% 7%; --foreground: 220 21% 92%;
  --card: 222 15% 11%; --card-foreground: 220 21% 92%;
  --muted: 222 16% 14%; --muted-foreground: 217 9% 59%;
  --border: 218 14% 20%; --input: 218 14% 20%;
  --primary: 218 100% 65%; --primary-foreground: 0 0% 100%;
  --secondary: 221 19% 17%; --secondary-foreground: 220 21% 92%;
  --accent: 221 19% 17%; --accent-foreground: 220 21% 92%;
  --ring: 218 100% 65%;
  --radius: 8px;
  --font-sans: -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body, #root { height: 100%; }
body {
  font: 13px/1.6 var(--font-sans);
  background: hsl(var(--background, 222 19% 7%)); color: hsl(var(--foreground, 220 21% 92%));
  overflow: hidden;
}
button { font: inherit; color: inherit; background: none; border: 0; cursor: pointer; }
input, textarea, select {
  font: inherit; color: hsl(var(--foreground, 220 21% 92%)); background: hsl(var(--background, 222 19% 7%));
  border: 1px solid hsl(var(--border, 218 14% 20%)); border-radius: 6px; padding: 5px 9px;
  outline: none; width: 100%;
}
input:focus, textarea:focus, select:focus { border-color: hsl(var(--ring, 218 100% 65%)); }
textarea { resize: vertical; min-height: 56px; }
select { cursor: pointer; }

.app { position: relative; display: flex; flex-direction: column; height: 100%; }

/* ── header ── */
/*
 * The panel can be maximised to the whole window. A 1900px-wide text field or
 * to-do row is not "more room", it is unreadable — so the content column keeps
 * a readable width and centres itself, while the rules and the editor's top
 * border still span the full pane. At side-panel widths this is a no-op.
 */
.hd {
  flex-shrink: 0; border-bottom: 1px solid hsl(var(--border, 218 14% 20%));
  padding: 10px max(12px, calc((100% - 800px) / 2)) 8px;
  display: flex; flex-direction: column; gap: 8px;
}
.hd-row { display: flex; align-items: center; gap: 6px; }
.tabs { display: flex; gap: 2px; background: hsl(var(--muted, 222 16% 14%)); border-radius: 7px; padding: 2px; }
.tab {
  padding: 4px 12px; border-radius: 5px; font-size: 12.5px;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.tab[data-on="true"] { background: hsl(var(--card, 222 15% 11%)); color: hsl(var(--foreground, 220 21% 92%)); }
.tab .n {
  display: inline-block; margin-left: 5px; padding: 0 5px; border-radius: 8px;
  background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%));
  font-size: 10.5px; line-height: 15px; vertical-align: 1px;
}
.grow { flex: 1; }
.btn {
  padding: 5px 12px; border-radius: 6px; font-size: 12.5px;
  border: 1px solid hsl(var(--border, 218 14% 20%)); color: hsl(var(--foreground, 220 21% 92%));
}
.btn:hover { background: hsl(var(--accent, 221 19% 17%)); }
.btn.primary { background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%)); border-color: transparent; }
.btn.primary:hover { filter: brightness(1.08); }
.btn.tiny { padding: 2px 8px; font-size: 11.5px; }
.btn:disabled { opacity: .45; cursor: default; }

/* The one thing a user must know and would otherwise have to discover. */
.caveat {
  font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%));
  display: flex; align-items: baseline; gap: 6px;
}
.caveat b { font-weight: 600; color: hsl(var(--secondary-foreground, 220 21% 92%)); }

/* ── body ── */
.body {
  flex: 1; min-height: 0; overflow-y: auto;
  padding: 10px max(14px, calc((100% - 900px) / 2)) 100px;
}

.group-hd {
  display: flex; align-items: center; gap: 8px;
  font-size: 11.5px; font-weight: 600; letter-spacing: .3px;
  color: hsl(var(--muted-foreground, 217 9% 59%)); padding: 12px 2px 5px;
}
.group-hd[data-first="true"] { padding-top: 4px; }
.group-hd.overdue { color: #e0663f; }

.row {
  display: flex; align-items: flex-start; gap: 9px;
  padding: 7px 8px; border-radius: 7px; cursor: pointer;
  border: 1px solid transparent;
}
.row:hover { background: hsl(var(--accent, 221 19% 17%)); }
.row[data-done="true"] .title { color: hsl(var(--muted-foreground, 217 9% 59%)); text-decoration: line-through; }
.row[data-open="true"] { background: hsl(var(--accent, 221 19% 17%)); border-color: hsl(var(--border, 218 14% 20%)); }
.tick {
  position: relative;
  flex-shrink: 0; width: 17px; height: 17px; margin-top: 2px;
  border: 1.5px solid hsl(var(--muted-foreground, 217 9% 59%)); border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  font-size: 11px; line-height: 1; color: transparent;
}
/* The circle is ~16px, so near-misses land on the row underneath and open the
   item editor instead of toggling it. This invisible halo widens the hit
   target without moving the circle; :hover still fires for the whole halo. */
.tick::before { content: ''; position: absolute; inset: -8px -6px; border-radius: 50%; }
.tick[data-done="true"] { background: hsl(var(--primary, 218 100% 65%)); border-color: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%)); }
.tick:hover { border-color: hsl(var(--primary, 218 100% 65%)); }
.main { flex: 1; min-width: 0; }
.title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.when { font-size: 12px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.when.overdue { color: #e0663f; }
.meta {
  display: flex; align-items: center; gap: 7px; flex-wrap: wrap;
  font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); margin-top: 1px;
}
.badge {
  padding: 0 5px; border-radius: 4px; background: hsl(var(--secondary, 221 19% 17%));
  color: hsl(var(--secondary-foreground, 220 21% 92%)); font-size: 10.5px; line-height: 16px;
}
.note { font-size: 12px; color: hsl(var(--muted-foreground, 217 9% 59%)); margin-top: 2px; white-space: pre-wrap; }

/* Whose item this is, when it is not the current project's. Deliberately
   quieter than the title — it is a label, not content. */
.ws-badge {
  margin-left: 6px; padding: 0 5px; border-radius: 4px;
  border: 1px solid hsl(var(--border, 220 14% 27%));
  color: hsl(var(--muted-foreground, 217 9% 59%));
  font-size: 10px; line-height: 15px; font-weight: 400; vertical-align: 1px;
  white-space: nowrap;
}

/* ── workspace filter ── */
.scope-row { display: flex; align-items: center; gap: 6px; padding: 2px 0 8px; }
.scope-label {
  font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%));
  margin-right: 1px; user-select: none;
}
.scope-chip {
  padding: 1px 10px; border-radius: 999px; cursor: pointer;
  border: 1px solid hsl(var(--border, 220 14% 27%));
  background: transparent; color: hsl(var(--muted-foreground, 217 9% 59%));
  font-size: 12px; line-height: 20px; font-family: inherit;
  max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.scope-chip[data-on="true"] {
  background: hsl(var(--secondary, 221 19% 17%));
  border-color: hsl(var(--secondary, 221 19% 17%));
  color: hsl(var(--secondary-foreground, 220 21% 92%));
}
.scope-chip:disabled { opacity: .4; cursor: default; }

.empty { text-align: center; color: hsl(var(--muted-foreground, 217 9% 59%)); padding: 40px 20px; font-size: 12.5px; }

/* ── calendar ── */
/* The panel can be maximised to the whole window, and a 7-column grid stretched
   across 1900px reads as empty tiles rather than a calendar. Every calendar
   surface keeps a calendar's proportions and centres itself instead. */
/* The 回顾 tab's own heading still uses the original, simpler header. */
.month-hd { display: flex; align-items: center; gap: 6px; padding: 4px 2px 10px; max-width: 800px; margin: 0 auto; }
.month-hd .label { font-size: 14px; font-weight: 600; margin-right: 2px; }

.cal-hd {
  flex-shrink: 0; display: flex; align-items: center; gap: 10px;
  padding: 10px max(14px, calc((100% - 900px) / 2)) 8px;
  border-bottom: 1px solid hsl(var(--border, 218 14% 20%));
  background: hsl(var(--background, 222 19% 7%));
}
.cal-title { font-size: 16px; font-weight: 650; letter-spacing: .2px; white-space: nowrap; }
.cal-title-wrap { position: relative; }
.cal-title-btn {
  display: inline-flex; align-items: center; gap: 3px;
  margin-left: -6px; padding: 4px 6px; border-radius: 7px;
  font-size: 16px; font-weight: 650; letter-spacing: .2px; white-space: nowrap;
}
.cal-title-btn:hover { background: hsl(var(--accent, 221 19% 17%)); }
.cal-title-btn svg { color: hsl(var(--muted-foreground, 217 9% 59%)); }

/* The month picker is anchored to the title, over the calendar, inside the
   panel. A transparent backdrop closes it without dimming the page. */
.picker-backdrop { position: fixed; inset: 0; z-index: 30; }
.month-picker {
  position: absolute; top: calc(100% + 6px); left: 0; z-index: 31;
  width: min(264px, calc(100vw - 28px)); padding: 10px;
  background: hsl(var(--card, 222 15% 11%)); color: hsl(var(--card-foreground, 220 21% 92%));
  border: 1px solid hsl(var(--border, 218 14% 20%)); border-radius: 12px;
  box-shadow: 0 18px 44px rgba(0, 0, 0, .2);
}
.mp-year {
  display: flex; align-items: center; justify-content: space-between; gap: 6px;
  padding: 0 2px 8px; font-size: 13px; font-weight: 600;
}
.mp-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
.mp-month { padding: 7px 0; border-radius: 8px; font-size: 12px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.mp-month:hover { background: hsl(var(--accent, 221 19% 17%)); color: hsl(var(--foreground, 220 21% 92%)); }
.mp-month[data-on="true"] {
  background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%));
  font-weight: 600;
}
.cal-nav {
  display: flex; align-items: center; gap: 1px;
  background: hsl(var(--muted, 222 16% 14%)); border-radius: 8px; padding: 2px;
}
.cal-nav button {
  height: 24px; min-width: 25px; padding: 0 5px; border-radius: 6px;
  display: inline-flex; align-items: center; justify-content: center;
  color: hsl(var(--muted-foreground, 217 9% 59%)); font-size: 12px;
}
.cal-nav button:hover { background: hsl(var(--card, 222 15% 11%)); color: hsl(var(--foreground, 220 21% 92%)); }
.cal-nav .today { padding: 0 9px; }
.cal-nav svg { width: 14px; height: 14px; }

.mode-tabs { display: flex; gap: 2px; background: hsl(var(--muted, 222 16% 14%)); border-radius: 8px; padding: 2px; }
.mode-tab { padding: 3px 11px; border-radius: 6px; font-size: 12px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.mode-tab:hover { color: hsl(var(--foreground, 220 21% 92%)); }
.mode-tab[data-on="true"] {
  background: hsl(var(--card, 222 15% 11%)); color: hsl(var(--foreground, 220 21% 92%));
  box-shadow: 0 1px 2px rgba(0, 0, 0, .08);
}

/* A row height, not a square aspect ratio: square cells turn a maximised
   panel's month into 270px-tall boxes and push the day list off screen. */
.grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; max-width: 900px; margin: 0 auto; }
.dow {
  padding: 6px 8px 8px; text-align: left;
  font-size: 11px; color: hsl(var(--muted-foreground, 217 9% 59%));
}
.cell {
  position: relative; border-radius: 8px; padding: 5px 7px 6px; min-height: 88px;
  display: flex; flex-direction: column; gap: 3px; align-items: stretch;
  text-align: left; border: 1px solid transparent; overflow: hidden;
  transition: background .12s ease;
}
.cell:hover { background: hsl(var(--accent, 221 19% 17%)); }
.cell[data-sel="true"] { background: hsl(var(--accent, 221 19% 17%)); }
.cell[data-out="true"] { opacity: .38; }
.cell-hd { display: flex; align-items: center; gap: 4px; min-height: 22px; }
.dnum {
  flex-shrink: 0; width: 22px; height: 22px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 12.5px; font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums;
}
.cell[data-today="true"] .dnum { background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%)); }
.lunar {
  font-size: 10px; line-height: 1.2; white-space: nowrap;
  color: hsl(var(--muted-foreground, 217 9% 59%)); overflow: hidden; text-overflow: ellipsis;
}
/* Festivals carry the same weight as the date itself — they are the reason a
   cell is looked at on that day. Colour comes from the theme so it holds up in
   both light and dark. */
.lunar[data-festival="true"] { color: hsl(var(--primary, 218 100% 65%)); font-weight: 600; }

.evs { display: flex; flex-direction: column; gap: 2px; overflow: hidden; }
.ev {
  display: flex; gap: 3px; align-items: baseline; padding: 1px 4px; border-radius: 4px;
  font-size: 10px; line-height: 13px; white-space: nowrap; overflow: hidden;
  background: hsl(var(--secondary, 221 19% 17%)); color: hsl(var(--secondary-foreground, 220 21% 92%));
}
.ev-t { flex-shrink: 0; opacity: .6; font-variant-numeric: tabular-nums; }
.ev-x { overflow: hidden; text-overflow: ellipsis; }
.ev[data-done="true"] { opacity: .45; text-decoration: line-through; }
.ev-more { background: transparent; color: hsl(var(--muted-foreground, 217 9% 59%)); padding: 0 4px; font-size: 9.5px; }

/* Dots are the narrow-width fallback: when a cell is too small to read a chip
   it still has room to say "there is something here". */
.cell-dots { display: none; gap: 3px; padding: 1px 2px; }
.cell-dot { width: 4px; height: 4px; border-radius: 50%; background: hsl(var(--primary, 218 100% 65%)); }
.cell-dot[data-done="true"] { opacity: .35; }
/* A day written about is worth finding again even if nothing was planned. */
.note-dot {
  position: absolute; right: 8px; top: 10px; width: 4px; height: 4px;
  border-radius: 50%; background: hsl(var(--muted-foreground, 217 9% 59%)); opacity: .55;
}

/* ── week: seven stacks, no hour axis ── */
.week {
  display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 6px;
  max-width: 900px; margin: 0 auto; align-items: start;
}
.wk-col { display: flex; flex-direction: column; gap: 5px; min-height: 150px; border-radius: 8px; padding: 4px; }
.wk-col:hover { background: hsl(var(--muted, 220 15% 12%)); }
.wk-hd { display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 5px 0 7px; border-radius: 6px; }
.wk-hd:hover { background: hsl(var(--accent, 221 19% 17%)); }
.wk-hd[data-sel="true"] { background: hsl(var(--accent, 221 19% 17%)); }
.wk-dow { font-size: 10.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.wk-dnum {
  width: 26px; height: 26px; border-radius: 50%; display: inline-flex;
  align-items: center; justify-content: center; font-size: 14px; font-weight: 600;
}
.wk-hd[data-today="true"] .wk-dnum { background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%)); }
.wk-lunar { font-size: 9.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.wk-lunar[data-festival="true"] { color: hsl(var(--primary, 218 100% 65%)); font-weight: 600; }
.wk-evs { display: flex; flex-direction: column; gap: 3px; }
.wk-ev {
  display: flex; flex-direction: column; gap: 1px; text-align: left;
  padding: 3px 5px; border-radius: 4px; font-size: 10.5px; line-height: 14px; overflow: hidden;
  background: hsl(var(--secondary, 221 19% 17%)); color: hsl(var(--secondary-foreground, 220 21% 92%));
}
.wk-ev:hover { filter: brightness(1.15); }
.wk-ev-t { opacity: .65; font-variant-numeric: tabular-nums; }
.wk-ev-x { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.wk-ev[data-done="true"] { opacity: .45; }
.wk-ev[data-done="true"] .wk-ev-x { text-decoration: line-through; }
.wk-add {
  display: flex; align-items: center; justify-content: center;
  border: 1px dashed hsl(var(--border, 218 14% 20%)); border-radius: 4px;
  color: hsl(var(--muted-foreground, 217 9% 59%)); font-size: 12px; line-height: 20px;
  opacity: 0; transition: opacity .12s;
}
.wk-add svg { width: 14px; height: 14px; }
.wk-col:hover .wk-add, .wk-add:focus-visible { opacity: 1; }

/* ── day page: mini month + agenda ── */
.cal-split {
  display: grid; grid-template-columns: 236px minmax(0, 1fr);
  gap: 28px; max-width: 900px; margin: 0 auto; align-items: start;
}
.mini {
  border: 1px solid hsl(var(--border, 218 14% 20%)); border-radius: 12px;
  background: hsl(var(--card, 222 15% 11%)); padding: 7px 9px 9px;
  position: sticky; top: 4px;
}
.mini-hd { display: flex; align-items: center; gap: 2px; padding: 1px 1px 6px; }
.mini-title { font-size: 12.5px; font-weight: 600; padding-left: 2px; }
.mini-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 1px; }
.mini-dow {
  text-align: center; font-size: 9.5px; padding: 2px 0 5px;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.mini-cell {
  position: relative; min-height: 39px; padding: 2px 0 3px; border-radius: 7px;
  display: flex; flex-direction: column; align-items: center; gap: 1px;
}
.mini-cell:hover { background: hsl(var(--accent, 221 19% 17%)); }
.mini-cell[data-out="true"] { opacity: .35; }
.mini-num {
  width: 22px; height: 22px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 11.5px; font-variant-numeric: tabular-nums;
}
.mini-cell[data-sel="true"] .mini-num {
  background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%));
  font-weight: 600;
}
.mini-cell[data-today="true"]:not([data-sel="true"]) .mini-num {
  color: hsl(var(--primary, 218 100% 65%)); font-weight: 700;
  box-shadow: inset 0 0 0 1px hsl(var(--primary, 218 100% 65%));
}
.mini-lunar {
  max-width: 100%; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  font-size: 8.5px; line-height: 1.2; color: hsl(var(--muted-foreground, 217 9% 59%));
}
.mini-lunar[data-festival="true"] { color: hsl(var(--primary, 218 100% 65%)); font-weight: 600; }
.mini-marks { display: flex; align-items: center; gap: 3px; height: 4px; margin-top: 1px; }
.mini-dot, .mini-note { width: 3px; height: 3px; border-radius: 50%; }
.mini-dot { background: hsl(var(--primary, 218 100% 65%)); }
.mini-note { background: hsl(var(--muted-foreground, 217 9% 59%)); opacity: .65; }

.day-pane { min-width: 0; }
.day-hd {
  display: flex; align-items: center; gap: 4px;
  padding: 1px 2px 11px; margin-bottom: 2px;
  border-bottom: 1px solid hsl(var(--border, 218 14% 20%));
}
.day-hd-date { display: flex; align-items: baseline; gap: 6px; min-width: 0; }
.day-hd-d { font-size: 17px; font-weight: 650; letter-spacing: .2px; white-space: nowrap; }
.day-hd-w { font-size: 12px; color: hsl(var(--muted-foreground, 217 9% 59%)); white-space: nowrap; }
.today-pill {
  padding: 0 7px; border-radius: 999px; font-size: 11px; line-height: 17px;
  background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%));
}
.icon-btn {
  width: 26px; height: 26px; border-radius: 6px;
  display: inline-flex; align-items: center; justify-content: center;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.icon-btn:hover { background: hsl(var(--accent, 221 19% 17%)); color: hsl(var(--foreground, 220 21% 92%)); }
.icon-btn svg { width: 15px; height: 15px; }

.agenda-sec { margin-top: 3px; position: relative; }
.sec-hd-row { display: flex; align-items: center; gap: 2px; }
.sec-hd-row .sec-hd { flex: 1; min-width: 0; }
.sec-add {
  flex-shrink: 0; width: 30px; height: 30px; border-radius: 8px;
  display: flex; align-items: center; justify-content: center;
  color: hsl(var(--foreground, 220 21% 92%)); opacity: .9;
  transition: opacity .12s ease, background .12s ease, color .12s ease;
}
.sec-add:hover {
  opacity: 1; background: hsl(var(--accent, 221 19% 17%));
  color: hsl(var(--foreground, 220 21% 92%));
}
.sec-add svg { width: var(--icon); height: var(--icon); }
.sec-add svg path { stroke-width: 2.2; }
.sec-hd {
  width: 100%; display: flex; align-items: center; gap: 6px;
  padding: 9px 2px 5px; text-align: left;
  font-size: 12px; font-weight: 600; color: hsl(var(--muted-foreground, 217 9% 59%));
}
.sec-hd:hover { color: hsl(var(--foreground, 220 21% 92%)); }
.sec-n { margin-left: auto; font-weight: 400; opacity: .7; }
.sec-hd svg { width: 14px; height: 14px; transition: transform .15s ease; }
.sec-hd .sec-grip { display: inline-flex; align-items: center; opacity: .35; }
.sec-hd:hover .sec-grip { opacity: .8; }
.sec-hd .sec-grip svg { width: 12px; height: 12px; }

.evt {
  display: flex; align-items: center; gap: 8px; position: relative;
  padding: 6px 8px; border-radius: 7px; cursor: pointer;
}
.evt:hover { background: hsl(var(--accent, 221 19% 17%)); }

/* ── drag to reorder on the day page ──
   A block or row being dragged dims; the target row shows a line above or
   below where the drop will land. None of this takes layout space. */
.agenda-sec[data-dragging="true"], .evt[data-dragging="true"] { opacity: .42; }
.agenda-sec[data-drop]::after, .evt[data-drop]::after {
  content: ''; position: absolute; left: 2px; right: 2px; height: 2px;
  background: hsl(var(--primary, 218 100% 65%)); border-radius: 2px;
  pointer-events: none; z-index: 1;
}
.agenda-sec[data-drop="before"]::after, .evt[data-drop="before"]::after { top: -1px; }
.agenda-sec[data-drop="after"]::after, .evt[data-drop="after"]::after { bottom: -1px; }
.day-pane[data-drag-active="true"] { user-select: none; -webkit-user-select: none; cursor: grabbing; }
.day-pane[data-drag-active="true"] * { cursor: grabbing !important; }
.evt .tick { margin-top: 0; width: 16px; height: 16px; flex-shrink: 0; }
.evt .task-status { margin-top: 0; width: 16px; height: 16px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; }
.task-status::before {
  content: ''; width: 8px; height: 8px; border-radius: 50%;
  background: hsl(var(--muted-foreground, 217 9% 59%)); opacity: .4;
}
.task-status[data-status="ok"]::before { background: #3fa663; opacity: 1; }
.task-status[data-status="missed"]::before,
.task-status[data-status="undelivered"]::before { background: #d9a441; opacity: 1; }
.task-status[data-status="failed"]::before { background: #e0663f; opacity: 1; }
.task-status[data-status="paused"]::before {
  background: #d9a441; opacity: 1; border-radius: 2px; width: 7px; height: 8px;
}
.evt-t {
  flex-shrink: 0; width: 38px; font-size: 11px;
  color: hsl(var(--muted-foreground, 217 9% 59%)); font-variant-numeric: tabular-nums;
}
.evt-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.evt-title {
  min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 12.5px; line-height: 1.5;
}
.evt[data-done="true"] .evt-title { color: hsl(var(--muted-foreground, 217 9% 59%)); text-decoration: line-through; }
.evt-meta {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  font-size: 10.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); line-height: 1.4;
}
.evt-when { font-variant-numeric: tabular-nums; }
.evt-note { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 280px; }
.row-del, .row-pause {
  flex-shrink: 0; width: 26px; height: 26px; border-radius: 6px;
  display: flex; align-items: center; justify-content: center;
  color: hsl(var(--foreground, 220 21% 92%));
  background: hsl(var(--card, 222 15% 11%));
  border: 1px solid hsl(var(--border, 218 14% 20%));
  box-shadow: 0 1px 2px rgba(0, 0, 0, .08);
  opacity: 0;
  transition: opacity .12s ease, color .12s ease, background .12s ease, border-color .12s ease;
}
.row-del { font-size: 17px; line-height: 1; }
.row-pause svg { width: 13px; height: 13px; }
.evt:hover .row-del, .evt:focus-within .row-del,
.record-block:hover .row-del, .record-block:focus-within .row-del { opacity: 1; }
.evt:hover .row-pause, .evt:focus-within .row-pause,
.find-row:hover .row-pause, .find-row:focus-within .row-pause,
.search-row-wrap:hover .row-pause, .search-row-wrap:focus-within .row-pause { opacity: 1; }
.row-pause:hover {
  background: hsl(var(--primary, 218 100% 65%));
  color: hsl(var(--primary-foreground, 0 0% 100%));
  border-color: transparent;
}
.row-del:hover { background: #e0663f; color: #fff; border-color: transparent; }
.mini-badge.paused { background: rgba(217, 164, 65, .18); color: #d9a441; }
.evt[data-paused="true"] .evt-title { color: hsl(var(--muted-foreground, 217 9% 59%)); }
.mini-badge {
  display: inline-flex; align-items: center; gap: 3px;
  padding: 0 5px; border-radius: 4px; line-height: 15px;
  background: hsl(var(--secondary, 221 19% 17%)); color: hsl(var(--secondary-foreground, 220 21% 92%));
  font-size: 10px; white-space: nowrap;
}
.mini-badge.agent { background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%)); }
.mini-badge.overdue { background: rgba(224, 102, 63, .12); color: #e0663f; padding: 0 5px; }
.agenda-sec[data-tone="overdue"] .sec-hd { color: #e0663f; }

/* ── the day's written record ── */
.record-block {
  position: relative;
  display: block; width: 100%; text-align: left; cursor: pointer;
  padding: 10px 12px; margin-bottom: 6px; border-radius: 10px;
  background: hsl(var(--muted, 222 16% 14%)); color: hsl(var(--foreground, 220 21% 92%));
  font-size: 12.5px; line-height: 1.7;
  transition: background .12s ease;
}
.record-block:hover { background: hsl(var(--accent, 221 19% 17%)); }
.record-block .row-del { position: absolute; top: 6px; right: 6px; }
.record-head { display: flex; align-items: center; gap: 8px; margin-bottom: 3px; }
.record-time {
  font-size: 10.5px; color: hsl(var(--muted-foreground, 217 9% 59%));
  font-variant-numeric: tabular-nums;
}
.record-scope { display: inline; font-size: 10.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.record-text { display: block; word-break: break-word; }

/* ── rendered Markdown (day view + editor preview) ── */
.md { word-break: break-word; overflow-wrap: anywhere; }
.md > :first-child { margin-top: 0; }
.md > :last-child { margin-bottom: 0; }
.md p { margin: 0 0 8px; }
.md h1, .md h2, .md h3, .md h4, .md h5, .md h6 {
  margin: 14px 0 6px; font-weight: 650; line-height: 1.35;
}
.md h1 { font-size: 1.25em; }
.md h2 { font-size: 1.15em; }
.md h3 { font-size: 1.05em; }
.md h4, .md h5, .md h6 { font-size: 1em; }
.md ul, .md ol { margin: 4px 0 8px; padding-left: 20px; }
.md li { margin: 2px 0; }
.md li > p { margin: 0; }
.md li:has(> input[type="checkbox"]) { list-style: none; margin-left: -20px; }
.md input[type="checkbox"] {
  /* The panel's base rule gives every input width:100% for form rows; a
     checkbox inside a list item must stay inline and small. */
  width: auto; padding: 0; border: 0; background: none;
  margin: 0 5px 0 0; vertical-align: -1px;
  accent-color: hsl(var(--primary, 218 100% 65%));
}
.md input[type="checkbox"]:not(:disabled) { cursor: pointer; }
.md blockquote {
  margin: 8px 0; padding: 2px 0 2px 10px;
  border-left: 2px solid hsl(var(--border, 218 14% 20%));
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.md code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .92em;
  background: hsl(var(--muted, 222 16% 14%)); border-radius: 4px; padding: 1px 4px;
}
.md pre {
  margin: 8px 0; padding: 10px 12px; border-radius: 8px;
  background: hsl(var(--muted, 222 16% 14%)); overflow-x: auto;
}
.md pre code { background: none; padding: 0; }
.md hr { margin: 12px 0; border: 0; border-top: 1px solid hsl(var(--border, 218 14% 20%)); }
.md a {
  color: hsl(var(--primary, 218 100% 65%));
  text-decoration: underline; text-underline-offset: 2px;
}
.md a:not([href]) { color: inherit; text-decoration: none; cursor: default; }
.md del { color: hsl(var(--muted-foreground, 217 9% 59%)); }
.md table {
  display: block; overflow-x: auto; margin: 8px 0;
  border-collapse: collapse; font-size: .95em;
}
.md th, .md td {
  border: 1px solid hsl(var(--border, 218 14% 20%));
  padding: 4px 8px; text-align: left;
}

/* A missed firing is the one thing that must not wait for a tab switch. */
.miss-banner {
  display: flex; align-items: center; gap: 8px; width: 100%; text-align: left;
  padding: 9px 12px; margin-bottom: 10px; border-radius: 10px;
  background: rgba(217, 164, 65, .12); border: 1px solid rgba(217, 164, 65, .3);
  color: hsl(var(--foreground, 220 21% 92%)); font-size: 12px; cursor: pointer;
}
.miss-banner b { font-weight: 600; }
.miss-banner span { margin-left: auto; color: hsl(var(--muted-foreground, 217 9% 59%)); }

/* ── the run-log entry in the calendar header ── */
.log-btn { position: relative; }
.count-badge {
  position: absolute; top: -3px; right: -4px;
  min-width: 14px; height: 14px; padding: 0 3px; border-radius: 7px;
  background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%));
  font-size: 9px; line-height: 14px; text-align: center;
}
.log-sheet {
  width: min(680px, 100%); max-height: 84vh;
  display: flex; flex-direction: column;
  background: hsl(var(--card, 222 15% 11%)); color: hsl(var(--card-foreground, 220 21% 92%));
  border: 1px solid hsl(var(--border, 218 14% 20%)); border-radius: 16px;
  padding: 16px; box-shadow: 0 24px 60px rgba(0, 0, 0, .24);
}
.log-sheet .sheet-hd { margin-bottom: 8px; }
.log-body { flex: 1; min-height: 0; overflow-y: auto; }

/* ── the create/edit sheet ── */
.sheet {
  width: min(560px, 100%); max-height: min(94vh, 940px); overflow-y: auto;
  background: hsl(var(--card, 222 15% 11%)); color: hsl(var(--card-foreground, 220 21% 92%));
  border: 1px solid hsl(var(--border, 218 14% 20%)); border-radius: 18px;
  padding: 18px; box-shadow: 0 24px 60px rgba(0, 0, 0, .28);
}
.sheet-hd { display: flex; align-items: center; gap: 8px; margin-bottom: 13px; }
.sheet-title { font-size: 16px; font-weight: 650; letter-spacing: .2px; }
.sheet-tabs {
  display: flex; gap: 2px; background: hsl(var(--muted, 222 16% 14%));
  border-radius: 10px; padding: 3px; margin-bottom: 13px;
}
.sheet-tab {
  flex: 1; padding: 7px 0; border-radius: 8px;
  font-size: 12.5px; color: hsl(var(--muted-foreground, 217 9% 59%));
  transition: background .12s ease, color .12s ease;
}
.sheet-tab:hover { color: hsl(var(--foreground, 220 21% 92%)); }
.sheet-tab[data-on="true"] {
  background: hsl(var(--card, 222 15% 11%)); color: hsl(var(--foreground, 220 21% 92%));
  font-weight: 600; box-shadow: 0 1px 3px rgba(0, 0, 0, .1);
}
.sheet-title-input {
  width: 100%; border: 0; background: hsl(var(--muted, 222 16% 14%));
  border-radius: 10px; padding: 11px 12px; margin-bottom: 9px;
  font-size: 14px; font-weight: 500;
}
.sheet-title-input:focus { outline: 1.5px solid hsl(var(--ring, 218 100% 65%) / .5); background: hsl(var(--card, 222 15% 11%)); }
.fld {
  display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
  background: hsl(var(--muted, 222 16% 14%)); border-radius: 10px;
  padding: 8px 10px; margin-bottom: 8px;
}
.fld-ico {
  flex-shrink: 0; width: 18px; height: 18px;
  display: flex; align-items: center; justify-content: center;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.fld-ico svg { width: 16px; height: 16px; }
.fld-label { font-size: 12px; color: hsl(var(--muted-foreground, 217 9% 59%)); white-space: nowrap; }
.fld select, .fld input[type="date"], .fld input[type="time"] {
  width: auto; flex: 1; min-width: 0; border: 0 !important; background: transparent !important;
  padding: 2px 0; font-size: 12.5px; box-shadow: none !important;
}
.fld input[type="date"] { flex: 1.35; }
.fld select { text-align: right; cursor: pointer; }
.fld input[type="date"], .fld input[type="time"] { font-variant-numeric: tabular-nums; }
.fld select:focus, .fld input:focus { outline: none; }
.fld-num {
  flex: 0 0 58px !important; width: 58px !important; text-align: right;
  border: 0 !important; background: hsl(var(--card, 222 15% 11%)) !important;
  border-radius: 5px; padding: 2px 6px !important; font-size: 12px;
}
.fld .chip { margin-left: auto; flex-shrink: 0; }
/*
 * Form values group: label stays on the left, controls sit on the right like
 * the 所属 select. It may wrap internally on a narrow pane without pushing the
 * label off the row.
 */
.fld-values {
  flex: 1 1 auto; min-width: 0;
  display: flex; align-items: center; justify-content: flex-end;
  gap: 8px; flex-wrap: wrap;
}
.fld-values .chip { margin-left: 0; }
.fld-col {
  background: hsl(var(--muted, 222 16% 14%)); border-radius: 10px;
  padding: 9px 11px; margin-bottom: 8px;
}
.fld-col > label {
  display: flex; align-items: center; gap: 5px;
  font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); margin-bottom: 5px;
}
.fld-col textarea {
  display: block; width: 100%; min-height: 52px; border: 0 !important;
  background: transparent !important; padding: 0; font-size: 12.5px; line-height: 1.6;
}
.fld-col textarea:focus { outline: none; }
/* The agent prompt is the field that carries a real instruction, so it gets
   room to show several lines before it starts scrolling internally. */
.fld-col textarea.sheet-agent-prompt {
  min-height: clamp(120px, 18vh, 180px);
  line-height: 1.65;
  resize: none;
  overflow-y: auto;
  max-height: min(34vh, 320px);
}
/* The agent prompt is the substance of a task: mark it, and let 「展开」 lift
   the height cap for prompts longer than the default. */
.fld-col.agent-box { border-left: 2px solid hsl(var(--primary, 218 100% 65%) / .55); }
.fld-col.agent-box[data-expanded="true"] textarea.sheet-agent-prompt {
  min-height: min(52vh, 440px);
  max-height: min(62vh, 560px);
}
.agent-expand {
  flex-shrink: 0; font-size: 11.5px; line-height: 1.4;
  color: hsl(var(--primary, 218 100% 65%)); opacity: .85;
}
.agent-expand:hover { opacity: 1; text-decoration: underline; }
.sheet-chips { padding: 0 2px 8px; }

/* ── 计划时间: pill controls + popovers ── */
.sched-picker { position: relative; }
.sched-pill {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  width: auto; height: 38px; padding: 0 14px; border-radius: 999px;
  border: 1px solid hsl(var(--border, 218 14% 20%));
  background: hsl(var(--card, 222 15% 11%));
  color: hsl(var(--foreground, 220 21% 92%));
  font-size: 13px; line-height: 1; white-space: nowrap; cursor: pointer;
}
.sched-pill:hover { border-color: hsl(var(--muted-foreground, 217 9% 59%) / .55); }
.sched-pill:focus-visible { outline: 1.5px solid hsl(var(--ring, 218 100% 65%) / .55); outline-offset: 1px; }
.sched-pill:disabled { opacity: .55; cursor: not-allowed; }
.field-picker { flex: 1 1 auto; min-width: 0; }
.field-date {
  width: 100%; min-width: 0; height: auto; min-height: 30px;
  padding: 4px 10px; border-radius: 6px;
  justify-content: flex-start; font-size: var(--fs-sm);
}
.sched-repeat, .sched-time { min-width: 106px; justify-content: space-between; }
.sched-picker.sched-grow { flex: 1; min-width: 0; }
.sched-picker.sched-grow .sched-time { width: 100%; }
.sched-minute { min-width: 78px; justify-content: space-between; }
.sched-date { min-width: 136px; justify-content: flex-start; font-variant-numeric: tabular-nums; }
.sched-number {
  width: 82px; min-width: 0; height: 38px; padding: 0 10px;
  border-radius: 999px; text-align: center; font-variant-numeric: tabular-nums;
}
.sched-inline-label { font-size: 13px; color: hsl(var(--foreground, 220 21% 92%)); }
.sched-unit { font-size: 12px; color: hsl(var(--muted-foreground, 217 9% 59%)); }

.sched-menu {
  position: absolute; top: calc(100% + 6px); left: 0; z-index: 60;
  min-width: 180px; padding: 6px; border-radius: 14px;
  background: hsl(var(--card, 222 15% 11%));
  border: 1px solid hsl(var(--border, 218 14% 20%));
  box-shadow: 0 16px 40px rgba(0, 0, 0, .2);
}
.sched-opt {
  display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 16px;
  padding: 8px 10px; border-radius: 9px; font-size: 13px; text-align: left;
  color: hsl(var(--foreground, 220 21% 92%));
}
.sched-opt:hover { background: hsl(var(--accent, 221 19% 17%)); }
.sched-opt[data-on="true"] { background: hsl(var(--accent, 221 19% 17%)); font-weight: 600; }
.sched-opt svg, .sched-time-opt svg { flex-shrink: 0; color: hsl(var(--primary, 218 100% 65%)); }

.time-menu {
  left: auto; right: 0; display: flex; gap: 4px; width: 300px; padding: 10px;
}
.time-col { flex: 1; min-width: 0; }
.time-col-hd {
  padding: 2px 0 6px; text-align: center; font-size: 11.5px;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.time-list {
  max-height: 280px; overflow-y: auto; overscroll-behavior: contain; padding-right: 2px;
}
.time-list::-webkit-scrollbar { width: 4px; }
.time-list::-webkit-scrollbar-thumb {
  background: hsl(var(--border, 218 14% 20%)); border-radius: 999px;
}
.sched-time-opt {
  display: flex; width: 100%; align-items: center; justify-content: space-between; gap: 8px;
  padding: 7px 9px; border-radius: 9px; font-size: 13px;
  font-variant-numeric: tabular-nums; color: hsl(var(--foreground, 220 21% 92%));
}
.sched-time-opt:hover { background: hsl(var(--accent, 221 19% 17%)); }
.sched-time-opt[data-on="true"] { background: hsl(var(--accent, 221 19% 17%)); }
.minute-menu { width: 120px; padding: 8px; }
.minute-menu .time-list { max-height: 280px; }

/* ── date calendar popover ── */
.date-menu { width: 300px; padding: 12px; border-radius: 16px; }
.date-hd {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  margin-bottom: 6px;
}
.date-title { font-size: 15px; font-weight: 650; letter-spacing: .2px; }
.date-nav {
  display: flex; align-items: center; justify-content: center;
  width: 28px; height: 28px; border-radius: 8px;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.date-nav:hover {
  background: hsl(var(--accent, 221 19% 17%));
  color: hsl(var(--foreground, 220 21% 92%));
}
.date-week, .date-grid { display: grid; grid-template-columns: repeat(7, 1fr); }
.date-week { margin-bottom: 4px; }
.date-dow {
  padding: 4px 0; text-align: center; font-size: 11.5px;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.date-grid { gap: 2px; }
.date-cell {
  height: 34px; border-radius: 10px;
  text-align: center; font-size: 13px; font-variant-numeric: tabular-nums;
  color: hsl(var(--foreground, 220 21% 92%));
}
.date-cell:hover { background: hsl(var(--accent, 221 19% 17%)); }
.date-cell[data-out="true"] { color: hsl(var(--muted-foreground, 217 9% 59%)); opacity: .5; }
.date-cell[data-today="true"] { color: hsl(var(--primary, 218 100% 65%)); font-weight: 650; }
.date-cell[data-sel="true"] {
  background: hsl(var(--primary, 218 100% 65%));
  color: hsl(var(--primary-foreground, 0 0% 100%));
  font-weight: 650;
}
.date-cell[data-sel="true"]:hover { background: hsl(var(--primary, 218 100% 65%) / .88); }

.fld-opt {
  margin-left: 6px; font-size: 11px; font-weight: 400;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}

/* 千问-style pill action buttons */
.sheet-actions .btn { border-radius: 999px; padding: 7px 18px; }
.sheet-raw {
  margin-bottom: 8px; font-size: 12px;
}
.sheet-note {
  min-height: 190px; width: 100%; border: 0 !important;
  background: hsl(var(--muted, 222 16% 14%)) !important;
  border-radius: 10px; padding: 12px; font-size: 13px; line-height: 1.7;
}
.sheet-note:focus { outline: 1.5px solid hsl(var(--ring, 218 100% 65%) / .5); }

/* ── note editor toolbar + preview ── */
/*
 * The panel can be around 500px wide, so the formatting tools get a full row
 * of their own and 编写/预览 sits on the next row, right-aligned. Letting the
 * mode switch share row one pushed a single tool onto its own line instead.
 */
.md-toolbar {
  display: flex; flex-wrap: wrap; align-items: center; gap: 4px;
  margin: 0 0 8px;
}
.md-compact .sheet-note { min-height: 120px; }
.md-compact .md-preview { min-height: 120px; max-height: 32vh; }
.item-detail .md-editor { margin-top: 4px; }
/*
 * The field card already supplies the outer inset, but the textarea itself had
 * zero horizontal padding (the generic .fld-col textarea reset), which put the
 * caret against its rounded edge and made the start of the line look clipped.
 * Give the writing surface its own small inset.
 */
.item-detail textarea.sheet-note { padding: 6px 8px; border-radius: 6px; }
.md-tools {
  display: flex; flex-wrap: wrap; align-items: center; gap: 4px;
  flex: 1 1 auto; min-width: 0;
}
.md-mode-toggle { margin-left: auto; flex-shrink: 0; }
.md-tool-btn {
  display: inline-flex; align-items: center; justify-content: center;
  min-width: 28px; height: 26px; padding: 0 6px; border-radius: 6px;
  font-size: 12px; line-height: 1;
  color: hsl(var(--muted-foreground, 217 9% 59%));
  background: hsl(var(--muted, 222 16% 14%));
}
.md-tool-btn:hover {
  color: hsl(var(--foreground, 220 21% 92%));
  background: hsl(var(--accent, 221 19% 17%));
}
.md-tool-btn:disabled { opacity: .35; cursor: default; }
.md-tool-btn:disabled:hover {
  color: hsl(var(--muted-foreground, 217 9% 59%));
  background: hsl(var(--muted, 222 16% 14%));
}
.md-tool-sep { width: 1px; height: 16px; margin: 0 2px; background: hsl(var(--border, 218 14% 20%)); }
.md-preview {
  min-height: 190px; max-height: 46vh; overflow: auto;
  padding: 12px; border-radius: 10px;
  background: hsl(var(--muted, 222 16% 14%));
  font-size: 13px; line-height: 1.7;
}
.sheet-actions { display: flex; align-items: center; gap: 8px; margin-top: 14px; }
.sheet-actions .btn.primary { padding: 7px 16px; }
.search-sheet { width: min(620px, 100%); }
.search-box {
  display: flex; align-items: center; gap: 8px;
  background: hsl(var(--muted, 222 16% 14%)); border-radius: 10px; padding: 10px 12px;
}
.search-box > svg { flex-shrink: 0; width: 16px; height: 16px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.search-box input {
  flex: 1; width: auto; border: 0 !important; background: transparent !important;
  padding: 0; font-size: 13px;
}
.search-box input:focus { outline: none; }
.search-results { margin-top: 12px; }
.search-sec { margin-bottom: 10px; }
.search-sec-hd {
  padding: 6px 2px; font-size: 11.5px; font-weight: 600;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.search-row {
  display: flex; align-items: flex-start; gap: 9px; width: 100%; text-align: left;
  padding: 8px; border-radius: 8px; cursor: pointer;
}
.search-row:hover { background: hsl(var(--accent, 221 19% 17%)); }
.search-row-wrap { position: relative; display: flex; align-items: center; }
.search-row-wrap .search-row { min-width: 0; padding-right: 38px; }
.search-row-wrap.has-actions .search-row { padding-right: 68px; }
.search-row-wrap .row-pause { position: absolute; right: 34px; top: 50%; transform: translateY(-50%); }
.search-row[data-selected="true"] { background: rgba(79, 141, 255, .16); }
.search-check {
  flex-shrink: 0; width: 16px; height: 16px; margin-top: 1px;
  display: flex; align-items: center; justify-content: center;
  border: 1.5px solid hsl(var(--border, 218 14% 20%)); border-radius: 4px;
  font-size: 11px; line-height: 1; color: hsl(var(--primary-foreground, 0 0% 100%));
}
.search-check[data-on="true"] { background: hsl(var(--primary, 218 100% 65%)); border-color: transparent; }
.search-del { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); }
.search-row-wrap:hover .row-del, .search-row-wrap:focus-within .row-del { opacity: 1; }
.find-select-bar { display: flex; align-items: center; gap: 6px; margin-left: auto; }
.find-selected-count {
  font-size: var(--fs-sm); color: hsl(var(--muted-foreground, 217 9% 59%));
  font-variant-numeric: tabular-nums; white-space: nowrap;
}
.find-select-toggle {
  display: inline-flex; align-items: center; gap: 4px;
  padding: .2em .75em; border-radius: 999px;
  border: 1px solid hsl(var(--border, 218 14% 20%));
  font-size: var(--fs-sm); color: hsl(var(--muted-foreground, 217 9% 59%));
  cursor: pointer; white-space: nowrap;
  transition: background .12s ease, color .12s ease, border-color .12s ease;
}
.find-select-toggle svg { width: 13px; height: 13px; }
.find-select-toggle:hover {
  background: hsl(var(--accent, 221 19% 17%)); color: hsl(var(--foreground, 220 21% 92%));
  border-color: transparent;
}
.find-select-bar .btn.tiny {
  padding: .2em .75em; border-radius: 999px; font-size: var(--fs-sm);
  color: hsl(var(--muted-foreground, 217 9% 59%));
  white-space: nowrap;
}
.find-select-bar .btn.tiny:hover:not(:disabled) {
  background: hsl(var(--accent, 221 19% 17%)); color: hsl(var(--foreground, 220 21% 92%));
}
.find-select-bar .btn.tiny.danger {
  color: #e0663f; border-color: rgba(224, 102, 63, .35); background: rgba(224, 102, 63, .08);
}
.find-select-bar .btn.tiny.danger:hover:not(:disabled) {
  background: rgba(224, 102, 63, .16); color: #e0663f;
}
.search-type {
  flex-shrink: 0; margin-top: 1px; padding: 0 6px; border-radius: 4px;
  background: hsl(var(--secondary, 221 19% 17%)); color: hsl(var(--secondary-foreground, 220 21% 92%));
  font-size: 10px; line-height: 16px; white-space: nowrap;
}
.search-type[data-kind="task"] {
  background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%));
}
.search-type[data-kind="note"] {
  background: transparent; border: 1px solid hsl(var(--border, 218 14% 20%));
  color: hsl(var(--muted-foreground, 217 9% 59%)); line-height: 14px;
}
.search-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.search-title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; }
.search-title[data-done="true"] { color: hsl(var(--muted-foreground, 217 9% 59%)); text-decoration: line-through; }
.search-meta {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: 10.5px; color: hsl(var(--muted-foreground, 217 9% 59%));
}
.search-snippet {
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  font-size: 11.5px; line-height: 1.55; color: hsl(var(--muted-foreground, 217 9% 59%));
  white-space: pre-wrap; word-break: break-word;
}
.search-scope { flex-shrink: 0; padding-top: 2px; font-size: 10px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.search-hint {
  padding: 28px 10px; text-align: center; line-height: 1.8;
  color: hsl(var(--muted-foreground, 217 9% 59%)); font-size: 12px;
}
@media (max-width: 620px) {
  .sheet { padding: 14px; max-height: 92vh; }
  .log-sheet { padding: 14px; }
}

.sec-empty {
  display: flex; flex-direction: column; align-items: center; gap: 7px;
  width: 100%; padding: 20px 0 24px; border: 0; border-radius: 12px;
  background: none; font: inherit; font-size: 11.5px;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.sec-empty svg { width: 64px; height: 50px; opacity: .32; }
.sec-empty-action { cursor: pointer; transition: background .15s ease; }
.sec-empty-action:hover { background: hsl(var(--accent, 221 19% 17%)); }

/* ── floating add button ── */
.fab {
  position: absolute; right: 22px; bottom: 22px; z-index: 20;
  width: 48px; height: 48px; border-radius: 50%;
  display: flex; align-items: center; justify-content: center;
  background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%));
  box-shadow: 0 8px 20px rgba(0, 0, 0, .16), 0 2px 6px rgba(0, 0, 0, .08);
  transition: transform .15s ease, filter .15s ease;
}
.fab:hover { transform: translateY(-1px); filter: brightness(1.05); }
.fab:active { transform: translateY(0) scale(.98); }

/* ── undated backlog ── */
.unsched { max-width: 900px; margin: 14px auto 0; }
.unsched .group-hd { padding-top: 4px; }
.unsched-hint { font-size: 10.5px; font-weight: 400; opacity: .7; }
.unsched-items { display: flex; flex-wrap: wrap; gap: 5px; padding: 0 2px; }
.unsched-chip {
  max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  padding: 2px 9px; border-radius: 999px; font-size: 11.5px;
  border: 1px solid hsl(var(--border, 218 14% 20%)); color: hsl(var(--foreground, 220 21% 92%));
}
.unsched-chip:hover { background: hsl(var(--accent, 221 19% 17%)); }
.empty-lane { font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); padding: 0 2px; max-width: 900px; margin: 12px auto 0; }

/* Narrow panel: chips become illegible long before the grid does. */
@media (max-width: 640px) {
  .cal-split { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .mini { position: static; max-width: none; width: 100%; margin: 0; }
  .cal-hd { gap: 6px; flex-wrap: wrap; }
}
@media (max-width: 560px) {
  .evs { display: none; }
  .cell-dots { display: flex; }
  .cell { min-height: 66px; padding: 4px; }
  .dow { padding-left: 4px; font-size: 10px; }
  .lunar { font-size: 9px; }
}


/* ── log ── */
.log-row {
  display: flex; gap: 9px; padding: 7px 8px; border-radius: 7px;
  border-bottom: 1px solid hsl(var(--border, 218 14% 20%));
}
.log-row:last-child { border-bottom: 0; }
.st { flex-shrink: 0; width: 8px; height: 8px; border-radius: 50%; margin-top: 7px; }
.st.ok { background: #3fa663; }
.st.missed { background: #d9a441; }
.st.undelivered { background: #d9a441; }
.st.failed { background: #e0663f; }
.log-main { flex: 1; min-width: 0; }
.log-title { display: flex; align-items: baseline; gap: 7px; }
.log-title .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.log-sub { font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); }

/* ── editor ── */
.editor {
  border-top: 1px solid hsl(var(--border, 218 14% 20%)); background: hsl(var(--card, 222 15% 11%));
  padding: 12px max(12px, calc((100% - 800px) / 2));
  flex-shrink: 0; max-height: 62%; overflow-y: auto;
}
.field { margin-bottom: 9px; }
.field > label {
  display: block; font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); margin-bottom: 3px;
}
.f2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.chips { display: flex; gap: 5px; flex-wrap: wrap; }
.chip {
  padding: 3px 10px; border-radius: 14px; font-size: 12px;
  border: 1px solid hsl(var(--border, 218 14% 20%)); color: hsl(var(--muted-foreground, 217 9% 59%));
}
.chip[data-on="true"] { background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%)); border-color: transparent; }
.trig {
  display: flex; align-items: center; gap: 6px; margin-bottom: 6px;
  padding: 6px 8px; border: 1px solid hsl(var(--border, 218 14% 20%)); border-radius: 6px;
}
.trig .k { font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); flex-shrink: 0; }
.trig select, .trig input { width: auto; flex: 1; min-width: 0; padding: 3px 7px; font-size: 12px; }
.editor-actions { display: flex; gap: 7px; align-items: center; margin-top: 4px; }
.danger { color: #e0663f; }
.err {
  font-size: 12px; color: #e0663f; background: rgba(224,102,63,.1);
  border: 1px solid rgba(224,102,63,.3); border-radius: 6px;
  padding: 6px 9px; margin-bottom: 9px; white-space: pre-wrap;
}
.hint { font-size: 11.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); margin-top: 3px; }
.warn {
  font-size: 12px; color: #d9a441; background: rgba(217,164,65,.1);
  border: 1px solid rgba(217,164,65,.3); border-radius: 6px;
  padding: 6px 9px; margin-bottom: 9px;
}

/* ── 回顾: one page per day ── */
.day-col { margin-bottom: 14px; }
.day-label {
  display: flex; align-items: center; gap: 6px;
  font-size: 11.5px; font-weight: 600; letter-spacing: .3px;
  color: hsl(var(--muted-foreground, 217 9% 59%)); padding: 6px 2px;
}
.day-empty { font-size: 12.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); padding: 2px 2px 8px; }
.day-section { margin-bottom: 8px; }
.day-sec-hd { font-size: 11.5px; padding: 3px 2px; color: hsl(var(--muted-foreground, 217 9% 59%)); }
.day-sec-hd.done { color: #3fa663; }
.day-sec-hd.miss { color: #d9a441; }
.row .mark { width: 16px; text-align: center; color: #3fa663; flex-shrink: 0; margin-top: 2px; }
.day-note { min-height: 150px; line-height: 1.7; }
.note-other { padding: 6px 8px; margin-bottom: 6px; border-radius: 6px; background: hsl(var(--muted, 220 15% 12%)); }
.note-other-hd { font-size: 11px; font-weight: 600; color: hsl(var(--muted-foreground, 217 9% 59%)); margin-bottom: 3px; }
.note-other-body { font-size: 12.5px; line-height: 1.6; white-space: pre-wrap; }
.save-tag { font-size: 11px; font-weight: 400; color: hsl(var(--muted-foreground, 217 9% 59%)); }

/* ── confirm ── */
.mask {
  position: fixed; inset: 0; background: rgba(0,0,0,.5);
  display: flex; align-items: center; justify-content: center; padding: 24px; z-index: 50;
}
.dialog {
  background: hsl(var(--card, 222 15% 11%)); border: 1px solid hsl(var(--border, 218 14% 20%)); border-radius: var(--radius, 8px);
  padding: 16px; max-width: 320px; width: 100%;
}
.dialog h3 { font-size: 14px; margin-bottom: 6px; }
.dialog p { font-size: 12.5px; color: hsl(var(--muted-foreground, 217 9% 59%)); margin-bottom: 14px; }
.dialog .acts { display: flex; gap: 8px; justify-content: flex-end; }


/* ── find: search + recent activity in one sheet ── */
.find-sheet {
  display: flex; flex-direction: column;
  width: min(clamp(620px, 50vw, 820px), 100%);
  /* Fixed height: switching tabs or typing changes the result count, and a
     sheet that shrinks/grows recentres under the cursor — it reads as though
     the dialog closed and re-opened. Only the list scrolls. */
  height: min(88vh, 780px); max-height: min(88vh, 780px); overflow: hidden;
}
.find-sheet .sheet-hd, .find-sheet .search-box, .find-sheet .find-filters,
.find-sheet .find-select-bar { flex-shrink: 0; }
.find-filters { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 9px; }
.find-filter-group { display: flex; gap: 6px; flex-wrap: wrap; }
.find-filter {
  padding: .2em .75em; border-radius: 999px;
  border: 1px solid hsl(var(--border, 218 14% 20%));
  font-size: var(--fs-sm); color: hsl(var(--muted-foreground, 217 9% 59%));
  cursor: pointer;
}
.find-filter:hover { background: hsl(var(--accent, 221 19% 17%)); color: hsl(var(--foreground, 220 21% 92%)); }
.find-filter[data-on="true"] {
  background: hsl(var(--primary, 218 100% 65%)); color: hsl(var(--primary-foreground, 0 0% 100%));
  border-color: transparent;
}
.find-tab-badge {
  display: inline-block; margin-left: 5px; padding: 0 5px; border-radius: 8px;
  background: rgba(217, 164, 65, .22); color: #d9a441;
  font-size: 10.5px; line-height: 15px; vertical-align: 1px;
}
.find-filter[data-on="true"] .find-tab-badge { background: rgba(255, 255, 255, .22); color: inherit; }
.find-count {
  font-size: var(--fs-sm); font-weight: 600;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.find-group-toggle {
  display: flex; align-items: center; gap: 4px; width: 100%;
  padding: 6px 2px; font-size: var(--fs-sm); font-weight: 600; text-align: left;
  color: hsl(var(--muted-foreground, 217 9% 59%)); cursor: pointer;
}
.find-group-toggle:hover { color: hsl(var(--foreground, 220 21% 92%)); }
.find-group-toggle svg { width: 14px; height: 14px; }
.find-row .tick { margin-top: 1px; width: 16px; height: 16px; }
.find-row.todo-row { align-items: center; }
.todo-row .tick, .todo-row .find-check { margin-top: 0; }
.find-results { flex: 1; min-height: 0; overflow-y: auto; margin-top: 10px; }
.find-sec-hd {
  padding: 7px 2px 4px; font-size: var(--fs-sm); font-weight: 600;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.find-day { margin-top: 2px; }
.find-day-hd {
  padding: 8px 2px 3px; font-size: var(--fs-xs); font-weight: 600;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.find-row {
  display: flex; align-items: flex-start; gap: 9px;
  padding: 8px; border-radius: 8px;
}
.find-row:hover { background: hsl(var(--accent, 221 19% 17%)); }
.find-row:hover .row-del, .find-row:focus-within .row-del { opacity: 1; }
.find-row[data-selected="true"] { background: rgba(79, 141, 255, .16); }
.find-check { margin-top: 3px; }
.find-row .st { margin-top: 7px; }
.find-main {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;
  padding: 0; text-align: left; color: inherit;
}
button.find-main { cursor: pointer; }
button.find-main:disabled { cursor: default; }
.find-title {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: var(--fs-row); line-height: 1.45;
}
.find-title[data-done="true"] { color: hsl(var(--muted-foreground, 217 9% 59%)); text-decoration: line-through; }
.find-meta {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: var(--fs-xs); line-height: 1.45; color: hsl(var(--muted-foreground, 217 9% 59%));
}
.find-snippet {
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
  font-size: var(--fs-sm); line-height: 1.55; color: hsl(var(--muted-foreground, 217 9% 59%));
  white-space: pre-wrap; word-break: break-word;
}
.find-ico {
  flex-shrink: 0; width: 18px; height: 18px; margin-top: 1px;
  display: flex; align-items: center; justify-content: center;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.find-ico svg { width: 15px; height: 15px; }
.find-ico.done { color: #3fa663; }
.find-attention {
  margin-bottom: 8px; padding: 4px 10px 6px; border-radius: 10px;
  background: rgba(217, 164, 65, .1); border: 1px solid rgba(217, 164, 65, .3);
}
.find-attention .find-sec-hd { color: hsl(var(--foreground, 220 21% 92%)); }
.find-attention-hd { display: flex; align-items: center; gap: 8px; }
.find-attention-hd .find-sec-hd { padding-top: 4px; padding-bottom: 4px; }
.find-clear {
  display: block; width: 100%; margin: 10px 0 4px; padding: 10px;
  border-radius: 8px; text-align: center;
  font-size: var(--fs-sm); color: hsl(var(--muted-foreground, 217 9% 59%));
}
.find-clear:hover { background: rgba(224, 102, 63, .08); color: #e0663f; }
.find-btn { position: relative; }

/* ── 未排期: the undated backlog ── */
.backlog-btn { position: relative; }

/* ── quick-delete undo ── */
.undo-bar {
  position: fixed; left: 50%; bottom: 16px; transform: translateX(-50%);
  z-index: 70; display: flex; align-items: center; gap: 14px;
  max-width: calc(100% - 96px); padding: 9px 12px 9px 14px;
  border-radius: 999px;
  background: hsl(var(--card, 222 15% 11%));
  border: 1px solid hsl(var(--border, 218 14% 20%));
  box-shadow: 0 12px 34px rgba(0, 0, 0, .3);
  font-size: var(--fs-sm); color: hsl(var(--foreground, 220 21% 92%));
}
.undo-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.undo-btn { flex-shrink: 0; font-weight: 600; color: hsl(var(--primary, 218 100% 65%)); }
.undo-btn:hover { text-decoration: underline; }

.inbox-sheet {
  display: flex; flex-direction: column;
  width: min(560px, 100%); max-height: min(86vh, 720px); overflow: hidden;
}
.inbox-sheet .sheet-hd { flex-shrink: 0; }
.inbox-count {
  padding: 0 7px; border-radius: 999px;
  background: hsl(var(--muted, 222 16% 14%));
  font-size: var(--fs-xs); line-height: 1.7;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.inbox-hint {
  flex-shrink: 0; margin: -2px 0 8px;
  font-size: var(--fs-xs); line-height: 1.55;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.inbox-body { flex: 1; min-height: 0; overflow-y: auto; margin: 0 -4px; padding: 0 4px; }
.inbox-group { margin-bottom: 10px; }
.inbox-group-hd {
  display: flex; align-items: center; gap: 6px;
  padding: 7px 2px 4px; font-size: var(--fs-sm); font-weight: 600;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.inbox-current {
  padding: 0 5px; border-radius: 5px;
  font-size: var(--fs-mini); font-weight: 500;
  background: hsl(var(--muted, 222 16% 14%));
}
.inbox-group-n { margin-left: auto; font-weight: 400; opacity: .7; }
.inbox-row {
  display: flex; align-items: flex-start; gap: 8px;
  padding: 7px 8px; border-radius: 8px;
}
.inbox-row:hover { background: hsl(var(--accent, 221 19% 17%)); }
.inbox-row .tick { margin-top: 1px; width: 16px; height: 16px; flex-shrink: 0; }
.inbox-main {
  flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px;
  padding: 0; text-align: left; color: inherit; cursor: pointer;
}
.inbox-title {
  overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  font-size: var(--fs-row); line-height: 1.45;
}
.inbox-title[data-done="true"] {
  color: hsl(var(--muted-foreground, 217 9% 59%)); text-decoration: line-through;
}
.inbox-meta {
  display: flex; gap: 8px; min-width: 0;
  font-size: var(--fs-xs); line-height: 1.45;
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.inbox-note { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.inbox-acts { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.inbox-act {
  padding: 3px 8px; border-radius: 999px;
  border: 1px solid hsl(var(--border, 218 14% 20%));
  font-size: var(--fs-xs); color: hsl(var(--muted-foreground, 217 9% 59%));
  white-space: nowrap;
}
.inbox-act:hover {
  border-color: hsl(var(--primary, 218 100% 65%));
  color: hsl(var(--primary, 218 100% 65%));
}
.inbox-done-toggle {
  display: block; width: 100%; margin: 4px 0 10px; padding: 8px 2px;
  border-top: 1px solid hsl(var(--border, 218 14% 20%));
  text-align: left; font-size: var(--fs-sm);
  color: hsl(var(--muted-foreground, 217 9% 59%));
}
.inbox-done-toggle:hover { color: hsl(var(--foreground, 220 21% 92%)); }
.inbox-done-toggle span { opacity: .7; }

/* ── adaptive sizing ───────────────────────────────────────────────────────
 * The panel is a resizable native pane: a sidebar, a maximised window, or the
 * wide column left after collapsing the chat. vw in this page is the pane's
 * own width, so clamp() lets the calendar and the day page grow with it while
 * keeping every size readable at the narrow end. The narrow rules at the very
 * bottom are repeated on purpose: these overrides come after them.
 */
:root {
  --fs-body: clamp(14px, 1.35vw, 18px);
  --fs-title: clamp(18px, 1.75vw, 24px);
  --fs-day: clamp(19px, 1.9vw, 26px);
  --fs-row: clamp(13.5px, 1.3vw, 17px);
  --fs-sm: clamp(12.5px, 1.25vw, 15px);
  --fs-xs: clamp(11px, 1.1vw, 13.5px);
  --fs-mini: clamp(9.5px, 0.95vw, 11.5px);
  --content-w: clamp(720px, 86vw, 1400px);
  --mini-w: clamp(240px, 20vw, 330px);
  --cell-h: clamp(92px, 9vw, 140px);
  --icon: clamp(15px, 1.1vw, 18px);
  --fab: clamp(48px, 3.6vw, 60px);
}
body { font-size: var(--fs-body); }
.cal-hd {
  gap: clamp(8px, 1vw, 14px);
  padding: clamp(10px, 1vw, 16px) max(14px, calc((100% - var(--content-w)) / 2)) clamp(8px, .8vw, 12px);
}
.body {
  padding: clamp(10px, 1vw, 16px) max(14px, calc((100% - var(--content-w)) / 2)) clamp(90px, 8vw, 120px);
}
.grid, .week, .cal-split { max-width: var(--content-w); }
.grid { gap: clamp(2px, .3vw, 4px); }
.week { gap: clamp(6px, .6vw, 10px); }
.cal-split { grid-template-columns: var(--mini-w) minmax(0, 1fr); gap: clamp(20px, 2vw, 34px); }

.cal-title-btn { font-size: var(--fs-title); padding: .25em .4em; }
.cal-nav button { height: clamp(24px, 2.2vw, 30px); min-width: clamp(25px, 2.4vw, 32px); font-size: var(--fs-sm); }
.cal-nav svg { width: var(--icon); height: var(--icon); }
.mode-tab { font-size: var(--fs-sm); padding: .3em .9em; }
.icon-btn { width: clamp(26px, 2.5vw, 32px); height: clamp(26px, 2.5vw, 32px); }
.icon-btn svg { width: var(--icon); height: var(--icon); }
/* The magnifier is the panel's only header action now, so it gets more
   presence than a plain 15px glyph. */
.find-btn { width: clamp(30px, 2.8vw, 36px); height: clamp(30px, 2.8vw, 36px); }
.find-btn svg { width: clamp(19px, 1.6vw, 23px); height: clamp(19px, 1.6vw, 23px); }
.count-badge { font-size: var(--fs-mini); }

.dow { font-size: var(--fs-sm); padding: .5em .6em .7em; }
.cell { min-height: var(--cell-h); padding: clamp(5px, .5vw, 8px) clamp(7px, .6vw, 10px); }
.dnum { width: clamp(24px, 2vw, 32px); height: clamp(24px, 2vw, 32px); font-size: clamp(13.5px, 1.2vw, 17px); }
.lunar { font-size: var(--fs-xs); }
.ev { font-size: var(--fs-xs); line-height: 1.35; }
.ev-more { font-size: var(--fs-mini); }

.wk-dow { font-size: var(--fs-sm); }
.wk-dnum { width: clamp(27px, 2.3vw, 34px); height: clamp(27px, 2.3vw, 34px); font-size: clamp(15px, 1.1vw, 18px); }
.wk-lunar { font-size: var(--fs-mini); }
.wk-ev { font-size: var(--fs-xs); line-height: 1.35; }

.mini { padding: clamp(7px, .7vw, 10px) clamp(9px, .8vw, 12px) clamp(9px, .8vw, 12px); }
.mini-title { font-size: var(--fs-sm); }
.mini-dow { font-size: var(--fs-mini); }
.mini-cell { min-height: clamp(40px, 3.8vw, 54px); }
.mini-num { width: clamp(23px, 1.8vw, 30px); height: clamp(23px, 1.8vw, 30px); font-size: clamp(12px, 1vw, 14px); }
.mini-lunar { font-size: var(--fs-mini); }

.day-hd { padding-bottom: clamp(11px, 1vw, 16px); }
.day-hd-d { font-size: var(--fs-day); }
.day-hd-w { font-size: var(--fs-sm); }
.today-pill { font-size: var(--fs-xs); line-height: 1.6; padding: 0 .6em; }
.sec-hd { font-size: var(--fs-sm); padding: clamp(8px, .8vw, 12px) 2px .35em; }
.sec-hd svg { width: var(--icon); height: var(--icon); }
.evt { padding: clamp(6px, .55vw, 9px) clamp(8px, .7vw, 11px); gap: clamp(8px, .8vw, 12px); }
.evt .tick { width: clamp(16px, 1.3vw, 20px); height: clamp(16px, 1.3vw, 20px); }
.evt .task-status { width: clamp(16px, 1.3vw, 20px); height: clamp(16px, 1.3vw, 20px); }
.evt-t { width: clamp(38px, 3.5vw, 52px); font-size: var(--fs-sm); }
.evt-title { font-size: var(--fs-row); }
.evt-meta { font-size: var(--fs-xs); }
.mini-badge { font-size: var(--fs-mini); line-height: 1.5; padding: 0 .4em; }
.ws-badge { font-size: var(--fs-mini); line-height: 1.5; }
.record-block { font-size: var(--fs-row); padding: clamp(10px, .9vw, 14px) clamp(12px, 1vw, 16px); }
.record-scope { font-size: var(--fs-xs); }
.sec-empty { font-size: var(--fs-sm); padding: clamp(20px, 2vw, 30px) 0 clamp(24px, 2.4vw, 36px); }
.sec-empty svg { width: clamp(64px, 6vw, 84px); height: auto; }
.miss-banner { font-size: var(--fs-sm); }
.fab { width: var(--fab); height: var(--fab); }
.fab svg { width: clamp(22px, 2vw, 28px); height: clamp(22px, 2vw, 28px); }
.empty { font-size: var(--fs-row); }
.hint { font-size: var(--fs-sm); }
.err, .warn { font-size: var(--fs-sm); }
.btn { font-size: clamp(12.5px, .3vw + 10.5px, 15px); padding: .4em .9em; }
.btn.tiny { font-size: var(--fs-xs); padding: .15em .6em; }
.chip { font-size: var(--fs-sm); padding: .25em .8em; }

.sheet {
  width: min(clamp(560px, 46vw, 720px), 100%);
  padding: clamp(16px, 1.5vw, 24px);
}
.sheet-title { font-size: clamp(17px, .5vw + 14px, 22px); }
.sheet-tab { font-size: var(--fs-sm); padding: .55em 0; }
.sheet-title-input { font-size: clamp(14.5px, .35vw + 12px, 17px); padding: clamp(11px, 1vw, 14px) clamp(12px, 1vw, 16px); }
.fld { padding: clamp(8px, .8vw, 12px) clamp(10px, 1vw, 14px); }
.fld-ico svg { width: var(--icon); height: var(--icon); }
.fld-label { font-size: var(--fs-sm); }
.fld select, .fld input[type="date"], .fld input[type="time"] { font-size: var(--fs-sm); }
.fld-col { padding: clamp(9px, .9vw, 13px) clamp(11px, 1vw, 15px); }
.fld-col > label { font-size: var(--fs-sm); }
.fld-col textarea { font-size: var(--fs-sm); }
.agent-expand { font-size: var(--fs-xs); }
.sheet-note { font-size: var(--fs-row); min-height: clamp(190px, 22vh, 260px); padding: clamp(12px, 1.1vw, 16px); }
.sheet-actions { gap: clamp(8px, .7vw, 12px); }

.search-sheet { width: min(clamp(620px, 50vw, 800px), 100%); }
.search-box { padding: clamp(10px, .9vw, 14px) clamp(12px, 1vw, 16px); }
.search-box input { font-size: var(--fs-row); }
.search-box > svg { width: clamp(17px, 1.5vw, 20px); height: clamp(17px, 1.5vw, 20px); }
.search-sec-hd { font-size: var(--fs-sm); }
.search-row { padding: clamp(8px, .7vw, 11px); }
.search-title { font-size: var(--fs-row); }
.search-meta { font-size: var(--fs-xs); }
.search-snippet { font-size: var(--fs-sm); }
.search-type { font-size: var(--fs-mini); line-height: 1.6; }
.search-scope { font-size: var(--fs-mini); }
.search-hint { font-size: var(--fs-sm); }

.month-picker { width: min(clamp(264px, 20vw, 320px), calc(100vw - 28px)); padding: clamp(10px, 1vw, 14px); }
.mp-year { font-size: var(--fs-row); }
.mp-month { font-size: var(--fs-sm); padding: .6em 0; }
.log-sheet { width: min(clamp(680px, 58vw, 820px), 100%); padding: clamp(16px, 1.5vw, 24px); }
.log-row { padding: clamp(7px, .6vw, 10px) clamp(8px, .7vw, 12px); }
.log-sub { font-size: var(--fs-sm); }
.badge { font-size: var(--fs-xs); }
.group-hd { font-size: var(--fs-sm); }
.mask { padding: clamp(18px, 2vw, 28px); }
.dialog { max-width: clamp(320px, 32vw, 420px); padding: clamp(16px, 1.5vw, 22px); }
.dialog h3 { font-size: var(--fs-day); }
.dialog p { font-size: var(--fs-sm); }

@media (max-width: 640px) {
  .cal-split { grid-template-columns: minmax(0, 1fr); gap: 10px; }
  .mini { position: static; max-width: none; width: 100%; margin: 0; }
  .cal-hd { gap: 6px; flex-wrap: wrap; }
}
@media (max-width: 560px) {
  .evs { display: none; }
  .cell-dots { display: flex; }
  .cell { min-height: 66px; padding: 4px; }
  .dow { padding-left: 4px; font-size: 10px; }
  .lunar { font-size: 9px; }
}
`;
