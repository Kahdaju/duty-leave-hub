import { addDays, diffDays } from "./dates";

/** Shape stored in Supabase (`public.rotation_settings`). */
export interface RotationSettings {
  anchor_date: string;
  on_days: number;
  off_days: number;
}

/**
 * Default rotation: a 24-hour duty day followed by 48 hours off, with the
 * first duty shift starting on 2 January 2027.
 */
export const DEFAULT_ROTATION: RotationSettings = {
  anchor_date: "2027-01-02",
  on_days: 1,
  off_days: 2,
};

/** Total length of one rotation cycle, in days. */
export function cycleDays(rotation: RotationSettings): number {
  return rotation.on_days + rotation.off_days;
}

/**
 * Whether a calendar date falls on a duty day.
 * Dates before the rotation anchor are never duty days.
 */
export function isDutyDate(date: string, rotation: RotationSettings): boolean {
  const position = diffDays(rotation.anchor_date, date);
  if (position < 0) return false;
  return position % cycleDays(rotation) < rotation.on_days;
}

/** All duty days inside an inclusive date range (at most 10 years of scanning). */
export function dutyDatesInRange(
  start: string,
  end: string,
  rotation: RotationSettings,
): string[] {
  const total = diffDays(start, end);
  if (total < 0) return [];
  const dates: string[] = [];
  const last = Math.min(total, 3650);
  for (let i = 0; i <= last; i++) {
    const date = addDays(start, i);
    if (isDutyDate(date, rotation)) dates.push(date);
  }
  return dates;
}

/** The next `count` duty days on or after `from`. */
export function nextDutyDates(
  from: string,
  count: number,
  rotation: RotationSettings,
): string[] {
  const dates: string[] = [];
  let cursor = diffDays(rotation.anchor_date, from) < 0 ? rotation.anchor_date : from;
  const limit = count * cycleDays(rotation) + cycleDays(rotation) + 1;
  for (let i = 0; i < limit && dates.length < count; i++) {
    if (isDutyDate(cursor, rotation)) dates.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return dates;
}

/** The duty day on or before `from` (undefined if the schedule hasn't started). */
export function previousDutyDate(
  from: string,
  rotation: RotationSettings,
): string | undefined {
  let cursor = from;
  for (let i = 0; i < cycleDays(rotation) + 1; i++) {
    if (isDutyDate(cursor, rotation)) return cursor;
    cursor = addDays(cursor, -1);
  }
  return undefined;
}

/** e.g. "24 h on · 48 h off". */
export function describeRotation(rotation: RotationSettings): string {
  return `${rotation.on_days * 24} h on · ${rotation.off_days * 24} h off`;
}

/** The duty day two cycles from now, used to describe what "off" looks like. */
export function nextDutyAfter(date: string, rotation: RotationSettings): string {
  return addDays(date, cycleDays(rotation));
}
