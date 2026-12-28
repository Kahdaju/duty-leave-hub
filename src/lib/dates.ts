/**
 * Date-only helpers.
 *
 * Duty dates are calendar days, so every date is handled as a `YYYY-MM-DD`
 * string and all math happens at UTC midnight to keep it immune to the
 * browser's timezone and daylight-saving shifts.
 */

const pad = (n: number) => String(n).padStart(2, "0");

/** Parse a `YYYY-MM-DD` string into a UTC-midnight Date. */
export function parseDate(date: string): Date {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

/** Format a Date (interpreted in UTC) as `YYYY-MM-DD`. */
export function toDateString(date: Date): string {
  return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** Today's date in the visitor's local timezone, as `YYYY-MM-DD`. */
export function todayString(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Add (or subtract) whole days to a date string. */
export function addDays(date: string, days: number): string {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() + days);
  return toDateString(d);
}

/** Whole days between two date strings (`to - from`). */
export function diffDays(from: string, to: string): number {
  return Math.round((parseDate(to).getTime() - parseDate(from).getTime()) / 86_400_000);
}

/** True when the string is a real calendar date in `YYYY-MM-DD` form. */
export function isValidDateString(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  return toDateString(parseDate(value)) === value;
}

const utc = { timeZone: "UTC" } as const;

const longFormatter = new Intl.DateTimeFormat("en-GB", {
  ...utc,
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

const mediumFormatter = new Intl.DateTimeFormat("en-GB", {
  ...utc,
  weekday: "short",
  day: "numeric",
  month: "short",
});

const dayMonthFormatter = new Intl.DateTimeFormat("en-GB", {
  ...utc,
  day: "numeric",
  month: "short",
});

const dayMonthYearFormatter = new Intl.DateTimeFormat("en-GB", {
  ...utc,
  day: "numeric",
  month: "short",
  year: "numeric",
});

const weekdayFormatter = new Intl.DateTimeFormat("en-GB", {
  ...utc,
  weekday: "long",
});

const monthShortFormatter = new Intl.DateTimeFormat("en-GB", {
  ...utc,
  month: "short",
});

const monthFormatter = new Intl.DateTimeFormat("en-GB", {
  ...utc,
  month: "long",
  year: "numeric",
});

/** e.g. "Sat, 2 Jan 2027" */
export function formatDateLong(date: string): string {
  return longFormatter.format(parseDate(date));
}

/** e.g. "Sat, 2 Jan" */
export function formatDateMedium(date: string): string {
  return mediumFormatter.format(parseDate(date));
}

/** e.g. "2 Jan" */
export function formatDateShort(date: string): string {
  return dayMonthFormatter.format(parseDate(date));
}

/** e.g. "2 Jan 2027" */
export function formatDateDayMonthYear(date: string): string {
  return dayMonthYearFormatter.format(parseDate(date));
}

/** e.g. "Saturday" */
export function formatWeekday(date: string): string {
  return weekdayFormatter.format(parseDate(date));
}

/** e.g. "Jan" */
export function formatMonthShort(date: string): string {
  return monthShortFormatter.format(parseDate(date));
}

/** Day of the month as a plain number, e.g. 2. */
export function dayOfMonth(date: string): number {
  return Number(date.slice(8, 10));
}

/** e.g. "January 2027" for a zero-indexed month. */
export function formatMonthTitle(year: number, monthIndex: number): string {
  return monthFormatter.format(new Date(Date.UTC(year, monthIndex, 1)));
}

/** "2 Jan 2027 – 6 Jan 2027", collapsing to one date for single days. */
export function formatDateRange(start: string, end: string): string {
  if (start === end) return formatDateLong(start);
  const sameYear = start.slice(0, 4) === end.slice(0, 4);
  return sameYear
    ? `${formatDateDayMonthYear(start)} – ${formatDateShort(end)} ${end.slice(0, 4)}`
    : `${formatDateDayMonthYear(start)} – ${formatDateDayMonthYear(end)}`;
}

/**
 * The 42 dates (6 weeks, Sunday first) that make up a month calendar grid.
 */
export function monthGrid(year: number, monthIndex: number): string[] {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const firstString = toDateString(first);
  const gridStart = addDays(firstString, -first.getUTCDay());
  return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
}

const dateTimeFormatter = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

/** Format an ISO timestamp in the visitor's local time, e.g. "28 Dec 2026, 14:05". */
export function formatDateTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "—" : dateTimeFormatter.format(date);
}

/* ------------------------------------------------------------------ */
/* DD/MM/YYYY text entry                                               */
/* ------------------------------------------------------------------ */

/** Format a `YYYY-MM-DD` date as `DD/MM/YYYY` (the format used in the date fields). */
export function formatDateDMY(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return "";
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

/**
 * Parse a `DD/MM/YYYY` date into `YYYY-MM-DD`.
 * Returns null when the text isn't a real calendar date.
 */
export function parseDateDMY(value: string): string | null {
  const match = value.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!match) return null;
  const day = match[1].padStart(2, "0");
  const month = match[2].padStart(2, "0");
  const iso = `${match[3]}-${month}-${day}`;
  return isValidDateString(iso) ? iso : null;
}

/**
 * As-you-type mask for `DD/MM/YYYY`: keeps digits only and inserts the
 * slashes, so typing "02012027" produces "02/01/2027".
 */
export function maskDMYInput(raw: string): string {
  const digits = raw.replace(/\D/g, "").slice(0, 8);
  const day = digits.slice(0, 2);
  const month = digits.slice(2, 4);
  const year = digits.slice(4, 8);
  return [day, month, year].filter((part) => part.length > 0).join("/");
}
