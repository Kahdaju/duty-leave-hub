import { addDays, diffDays } from "./dates";

/** Shape stored in Supabase (`public.rotation_settings`). */
export interface RotationSettings {
  anchor_date: string;
  on_days: number;
  off_days: number;
  /** Maximum number of people who may be on leave on the same duty day. */
  max_leave_slots: number;
}

/**
 * Default rotation: a 24-hour duty day followed by 48 hours off, with the
 * first duty shift starting on 2 January 2027, and one leave slot per duty day.
 */
export const DEFAULT_ROTATION: RotationSettings = {
  anchor_date: "2027-01-02",
  on_days: 1,
  off_days: 2,
  max_leave_slots: 1,
};

/** Upper bound for the leave-slot setting (the database allows 0–99). */
export const MAX_LEAVE_SLOTS_LIMIT = 99;

/**
 * Coerce whatever came back from the database (or localStorage) into a valid
 * RotationSettings object, falling back to the defaults for anything missing.
 */
export function normalizeRotation(
  row: Partial<RotationSettings> | null | undefined,
): RotationSettings {
  const anchor = row?.anchor_date;
  const on = Number(row?.on_days);
  const off = Number(row?.off_days);
  const slots = Number(row?.max_leave_slots);
  return {
    anchor_date: typeof anchor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(anchor)
      ? anchor
      : DEFAULT_ROTATION.anchor_date,
    on_days: Number.isFinite(on) && on >= 1 ? Math.min(Math.floor(on), 14) : DEFAULT_ROTATION.on_days,
    off_days: Number.isFinite(off) && off >= 1 ? Math.min(Math.floor(off), 28) : DEFAULT_ROTATION.off_days,
    max_leave_slots:
      row?.max_leave_slots !== undefined && Number.isFinite(slots) && slots >= 0
        ? Math.min(Math.floor(slots), MAX_LEAVE_SLOTS_LIMIT)
        : DEFAULT_ROTATION.max_leave_slots,
  };
}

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
