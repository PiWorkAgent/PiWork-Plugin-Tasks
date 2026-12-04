/**
 * Solar → lunar conversion for the calendar grid, 1900–2100.
 *
 * The month lengths of the Chinese lunar calendar are astronomical, not
 * computable from a formula, so every implementation ships a table. This one
 * uses the widely shared `lunarInfo` encoding: one integer per year, bits
 * 0x8000…0x10 are the twelve regular month lengths, bit 0x10000 says whether
 * the leap month has 30 days, and the low nibble is which month is the leap one
 * (0 = none).
 *
 * Only the parts a day cell needs are exposed: the day/month name and the
 * common festivals. The calendar shows "廿五" where the day is not a festival,
 * and the month name on the first of a lunar month ("九月") — the same
 * shorthand every Chinese calendar app uses.
 */

const LUNAR_INFO = [
  0x04bd8, 0x04ae0, 0x0a570, 0x054d5, 0x0d260, 0x0d950, 0x16554, 0x056a0, 0x09ad0, 0x055d2, // 1900–1909
  0x04ae0, 0x0a5b6, 0x0a4d0, 0x0d250, 0x1d255, 0x0b540, 0x0d6a0, 0x0ada2, 0x095b0, 0x14977, // 1910–1919
  0x04970, 0x0a4b0, 0x0b4b5, 0x06a50, 0x06d40, 0x1ab54, 0x02b60, 0x09570, 0x052f2, 0x04970, // 1920–1929
  0x06566, 0x0d4a0, 0x0ea50, 0x06e95, 0x05ad0, 0x02b60, 0x186e3, 0x092e0, 0x1c8d7, 0x0c950, // 1930–1939
  0x0d4a0, 0x1d8a6, 0x0b550, 0x056a0, 0x1a5b4, 0x025d0, 0x092d0, 0x0d2b2, 0x0a950, 0x0b557, // 1940–1949
  0x06ca0, 0x0b550, 0x15355, 0x04da0, 0x0a5b0, 0x14573, 0x052b0, 0x0a9a8, 0x0e950, 0x06aa0, // 1950–1959
  0x0aea6, 0x0ab50, 0x04b60, 0x0aae4, 0x0a570, 0x05260, 0x0f263, 0x0d950, 0x05b57, 0x056a0, // 1960–1969
  0x096d0, 0x04dd5, 0x04ad0, 0x0a4d0, 0x0d4d4, 0x0d250, 0x0d558, 0x0b540, 0x0b6a0, 0x195a6, // 1970–1979
  0x095b0, 0x049b0, 0x0a974, 0x0a4b0, 0x0b27a, 0x06a50, 0x06d40, 0x0af46, 0x0ab60, 0x09570, // 1980–1989
  0x04af5, 0x04970, 0x064b0, 0x074a3, 0x0ea50, 0x06b58, 0x055c0, 0x0ab60, 0x096d5, 0x092e0, // 1990–1999
  0x0c960, 0x0d954, 0x0d4a0, 0x0da50, 0x07552, 0x056a0, 0x0abb7, 0x025d0, 0x092d0, 0x0cab5, // 2000–2009
  0x0a950, 0x0b4a0, 0x0baa4, 0x0ad50, 0x055d9, 0x04ba0, 0x0a5b0, 0x15176, 0x052b0, 0x0a930, // 2010–2019
  0x07954, 0x06aa0, 0x0ad50, 0x05b52, 0x04b60, 0x0a6e6, 0x0a4e0, 0x0d260, 0x0ea65, 0x0d530, // 2020–2029
  0x05aa0, 0x076a3, 0x096d0, 0x04afb, 0x04ad0, 0x0a4d0, 0x1d0b6, 0x0d250, 0x0d520, 0x0dd45, // 2030–2039
  0x0b5a0, 0x056d0, 0x055b2, 0x049b0, 0x0a577, 0x0a4b0, 0x0aa50, 0x1b255, 0x06d20, 0x0ada0, // 2040–2049
  0x14b63, 0x09370, 0x049f8, 0x04970, 0x064b0, 0x168a6, 0x0ea50, 0x06b20, 0x1a6c4, 0x0aae0, // 2050–2059
  0x0a2e0, 0x0d2e3, 0x0c960, 0x0d557, 0x0d4a0, 0x0da50, 0x05d55, 0x056a0, 0x0a6d0, 0x055d4, // 2060–2069
  0x052d0, 0x0a9b8, 0x0a950, 0x0b4a0, 0x0b6a6, 0x0ad50, 0x055a0, 0x0aba4, 0x0a5b0, 0x052b0, // 2070–2079
  0x0b273, 0x06930, 0x07337, 0x06aa0, 0x0ad50, 0x14b55, 0x04b60, 0x0a570, 0x054e4, 0x0d160, // 2080–2089
  0x0e968, 0x0d520, 0x0daa0, 0x16aa6, 0x056d0, 0x04ae0, 0x0a9d4, 0x0a2d0, 0x0d150, 0x0f252, // 2090–2099
  0x0d520, // 2100
];

/** 1900-01-31 is lunar 1900 正月初一 — the epoch the table is anchored to. */
const ANCHOR_UTC = Date.UTC(1900, 0, 31);
const DAY_MS = 86_400_000;
const MIN_YEAR = 1900;
const MAX_YEAR = 2100;

const DAY_NAMES = [
  '初一', '初二', '初三', '初四', '初五', '初六', '初七', '初八', '初九', '初十',
  '十一', '十二', '十三', '十四', '十五', '十六', '十七', '十八', '十九', '二十',
  '廿一', '廿二', '廿三', '廿四', '廿五', '廿六', '廿七', '廿八', '廿九', '三十',
];

const MONTH_NAMES = ['正', '二', '三', '四', '五', '六', '七', '八', '九', '十', '冬', '腊'];

/** Festivals fixed to a lunar month/day. 除夕 is handled separately. */
const LUNAR_FESTIVALS: Record<string, string> = {
  '1-1': '春节',
  '1-15': '元宵',
  '2-2': '龙抬头',
  '5-5': '端午',
  '7-7': '七夕',
  '8-15': '中秋',
  '9-9': '重阳',
  '12-8': '腊八',
};

/** Fixed-date solar festivals worth a label on a personal calendar. */
const SOLAR_FESTIVALS: Record<string, string> = {
  '1-1': '元旦',
  '5-1': '劳动节',
  '10-1': '国庆',
};

const info = (year: number): number | undefined => LUNAR_INFO[year - MIN_YEAR];

const leapMonth = (year: number): number => (info(year) ?? 0) & 0xf;

const leapDays = (year: number): number =>
  leapMonth(year) === 0 ? 0 : (info(year)! & 0x10000) !== 0 ? 30 : 29;

const monthDays = (year: number, month: number): number =>
  (info(year)! & (0x10000 >> month)) !== 0 ? 30 : 29;

const yearDays = (year: number): number => {
  let sum = 348; // 12 × 29
  for (let bit = 0x8000; bit > 0x8; bit >>= 1) {
    if ((info(year)! & bit) !== 0) sum += 1;
  }
  return sum + leapDays(year);
};

/**
 * 清明 is a solar term, not a fixed date. This is the standard mean-solar-term
 * formula for the 20th and 21st centuries; it is accurate for the whole range
 * the table covers (the handful of published exceptions are all before 1900).
 */
function qingmingDay(year: number): number {
  const y = year % 100;
  const c = year >= 2000 ? 4.81 : 5.59;
  return Math.floor(y * 0.2422 + c) - Math.floor(y / 4);
}

export interface LunarDate {
  /** Lunar year. */
  year: number;
  /** 1–12, the ordinal month (a leap month shares its number). */
  month: number;
  /** 1–30. */
  day: number;
  isLeapMonth: boolean;
  /** `正月` / `闰六月`. */
  monthName: string;
  /** `初一` … `三十`. */
  dayName: string;
  /** What a day cell shows: festival, month name on day 1, else the day name. */
  label: string;
  /** Set when `label` is a festival — the cell tints it. */
  festival?: string;
}

/**
 * One year's months in calendar order, with the leap month inserted where it
 * belongs. A leap month repeats the preceding month's number — 闰六月 comes
 * after 六月 and before 七月.
 */
function monthSlots(year: number): Array<{ month: number; leap: boolean; days: number }> {
  const leap = leapMonth(year);
  const slots: Array<{ month: number; leap: boolean; days: number }> = [];
  for (let m = 1; m <= 12; m++) {
    slots.push({ month: m, leap: false, days: monthDays(year, m) });
    if (leap === m) slots.push({ month: m, leap: true, days: leapDays(year) });
  }
  return slots;
}

/** Convert a local calendar date to the lunar calendar, or null outside 1900–2100. */
export function toLunar(date: Date): LunarDate | null {
  const year = date.getFullYear();
  if (year < MIN_YEAR || year > MAX_YEAR) return null;

  // `Date.UTC` on the local Y/M/D removes DST from the subtraction: a day is
  // always 86 400 000 ms here, which is not true of local time.
  let offset = Math.floor((Date.UTC(year, date.getMonth(), date.getDate()) - ANCHOR_UTC) / DAY_MS);
  if (offset < 0) return null;

  // Walk whole lunar years until the offset falls inside one.
  let lunarYear = MIN_YEAR;
  for (; lunarYear <= MAX_YEAR; lunarYear++) {
    const days = yearDays(lunarYear);
    if (offset < days) break;
    offset -= days;
  }
  if (lunarYear > MAX_YEAR) return null;

  // The same walk over months; `offset` is now 0-based within the year.
  const slots = monthSlots(lunarYear);
  let slot = slots[slots.length - 1]!;
  for (const s of slots) {
    if (offset < s.days) {
      slot = s;
      break;
    }
    offset -= s.days;
  }

  const { month, leap: isLeapMonth } = slot;
  const day = offset + 1;
  const monthName = `${isLeapMonth ? '闰' : ''}${MONTH_NAMES[month - 1]}月`;
  const dayName = DAY_NAMES[day - 1] ?? '';

  const solarKey = `${date.getMonth() + 1}-${date.getDate()}`;
  const lunarKey = `${month}-${day}`;
  const festival =
    SOLAR_FESTIVALS[solarKey] ??
    (solarKey === `4-${qingmingDay(year)}` ? '清明' : undefined) ??
    // A leap month repeats a month's days but not its festivals: 闰五月初五
    // is not a second 端午.
    (isLeapMonth ? undefined : LUNAR_FESTIVALS[lunarKey]) ??
    (isNewYearsEve(date, month, day) ? '除夕' : undefined);

  return {
    year: lunarYear,
    month,
    day,
    isLeapMonth,
    monthName,
    dayName,
    label: festival ?? (day === 1 ? monthName : dayName),
    festival,
  };
}

/** True when `date` is the last day of the lunar year (the day before 正月初一). */
function isNewYearsEve(date: Date, month: number, day: number): boolean {
  // Only a 29th or 30th can be the last day; the guard keeps this from walking
  // the rest of 腊月 one day at a time while a month grid is rendered.
  if (month !== 12 || day < 29) return false;
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
  const tomorrow = toLunar(next);
  return tomorrow !== null && tomorrow.month === 1 && tomorrow.day === 1 && !tomorrow.isLeapMonth;
}

/** The label a day cell shows, or an empty string outside the supported range. */
export function lunarLabel(date: Date): string {
  return toLunar(date)?.label ?? '';
}
