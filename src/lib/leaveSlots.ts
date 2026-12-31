/**
 * Leave-slot rules.
 *
 * Each duty day has a maximum number of leave slots. The default comes from
 * `rotation_settings.max_leave_slots`, and an admin can raise or lower it for
 * specific date ranges with `leave_slot_overrides` (the latest matching
 * override wins). A request that covers a duty day whose slots are already
 * taken is auto-rejected.
 *
 * A request "holds" a slot while it is `pending` or `approved`; rejected
 * requests don't count.
 *
 * In Supabase the same rule is enforced by a BEFORE INSERT trigger
 * (`enforce_leave_slots` in supabase/schema.sql), so it applies even if a
 * request doesn't go through this app. These helpers mirror it for the UI
 * previews and for demo mode.
 */
import { formatDateDMY } from "./dates";
import type { RotationSettings } from "./rotation";
import type { LeaveRequest, LeaveSlotOverride } from "./types";

export type SlotRequest = Pick<LeaveRequest, "id" | "start_date" | "end_date" | "status">;

/** Returns the maximum number of leave slots for a date. */
export type SlotLimit = (date: string) => number;

/** Pending and approved requests hold a leave slot; rejected ones don't. */
export function holdsLeaveSlot(status: LeaveRequest["status"]): boolean {
  return status === "pending" || status === "approved";
}

/**
 * The effective leave-slot limit for each date: the latest created override
 * covering the date, otherwise the default from the rotation settings.
 */
export function makeSlotLimit(rotation: RotationSettings, overrides: LeaveSlotOverride[]): SlotLimit {
  const newestFirst = [...overrides].sort((a, b) => b.created_at.localeCompare(a.created_at));
  return (date: string) => {
    const match = newestFirst.find((o) => o.start_date <= date && date <= o.end_date);
    return match ? match.max_slots : rotation.max_leave_slots;
  };
}

/** A limit that is the same on every date. */
export function constantSlotLimit(maxSlots: number): SlotLimit {
  return () => maxSlots;
}

/** How many slots are taken on a date (optionally ignoring one request id). */
export function slotsTakenOn(date: string, requests: SlotRequest[], ignoreId?: string): number {
  let taken = 0;
  for (const request of requests) {
    if (request.id === ignoreId) continue;
    if (!holdsLeaveSlot(request.status)) continue;
    if (request.start_date <= date && request.end_date >= date) taken += 1;
  }
  return taken;
}

/** Slots still free on a date (never negative). */
export function slotsRemaining(date: string, requests: SlotRequest[], limit: SlotLimit): number {
  return Math.max(0, limit(date) - slotsTakenOn(date, requests));
}

/** True when every leave slot for the date is taken. */
export function isSlotFull(date: string, requests: SlotRequest[], limit: SlotLimit): boolean {
  return slotsTakenOn(date, requests) >= limit(date);
}

/** The duty dates on which every leave slot is already taken. */
export function fullDutyDates(
  dutyDates: string[],
  requests: SlotRequest[],
  limit: SlotLimit,
): string[] {
  return dutyDates.filter((date) => slotsTakenOn(date, requests) >= limit(date));
}

/** The admin note written on a request that is auto-rejected because slots are full. */
export function autoRejectNote(fullDates: string[]): string {
  const formatted = fullDates.map(formatDateDMY).join(", ");
  return `Auto-rejected: no leave slots left on ${formatted}.`;
}
