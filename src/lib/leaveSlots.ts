/**
 * Leave-slot rules.
 *
 * Each duty day has a maximum number of leave slots (set by an admin in
 * Schedule settings, stored as `rotation_settings.max_leave_slots`). A request
 * that covers a duty day whose slots are already taken is auto-rejected.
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
import type { LeaveRequest } from "./types";

export type SlotRequest = Pick<LeaveRequest, "id" | "start_date" | "end_date" | "status">;

/** Pending and approved requests hold a leave slot; rejected ones don't. */
export function holdsLeaveSlot(status: LeaveRequest["status"]): boolean {
  return status === "pending" || status === "approved";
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
export function slotsRemaining(date: string, requests: SlotRequest[], maxSlots: number): number {
  return Math.max(0, maxSlots - slotsTakenOn(date, requests));
}

/** The duty dates on which every leave slot is already taken. */
export function fullDutyDates(dutyDates: string[], requests: SlotRequest[], maxSlots: number): string[] {
  return dutyDates.filter((date) => slotsTakenOn(date, requests) >= maxSlots);
}

/** The admin note written on a request that is auto-rejected because slots are full. */
export function autoRejectNote(fullDates: string[], maxSlots: number): string {
  const formatted = fullDates.map(formatDateDMY).join(", ");
  return `Auto-rejected: no leave slots left on ${formatted} (maximum ${maxSlots} per duty day).`;
}
