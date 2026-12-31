/**
 * Duty strength rules.
 *
 * Every duty day should have a minimum of MIN_DUTY_PERSONNEL personnel
 * available (not on approved leave). Personnel whose role is "WRO" are
 * excluded from that count — they are extra hands, so they neither count
 * towards the minimum nor towards a shortfall. They still take leave like
 * everyone else and are shown in the leave information when they do.
 */
import type { LeaveRequest, Personnel } from "./types";

/** Minimum number of (non-WRO) personnel who should be available on a duty day. */
export const MIN_DUTY_PERSONNEL = 24;

/** True when a role string is the WRO designation (case-insensitive, trimmed). */
export function isWroRole(role: string | null | undefined): boolean {
  return (role ?? "").trim().toUpperCase() === "WRO";
}

/** True when a person's role is WRO. */
export function isWro(person: Pick<Personnel, "role">): boolean {
  return isWroRole(person.role);
}

export interface DutyStrength {
  /** Active personnel counted towards the minimum (everyone except WRO). */
  counted: number;
  /** Counted personnel on approved leave that day. */
  onLeave: number;
  /** Counted personnel with a pending request that day (still available until approved). */
  pending: number;
  /** counted - onLeave */
  available: number;
  /** Active WRO personnel — not counted towards the minimum. */
  wro: number;
  /** available - MIN_DUTY_PERSONNEL (negative means below the minimum). */
  balance: number;
  belowMinimum: boolean;
}

/** Who is available on a duty day, and whether that meets the minimum. */
export function dutyStrengthOn(
  date: string,
  personnel: Personnel[],
  requests: LeaveRequest[],
): DutyStrength {
  const active = personnel.filter((person) => person.active);
  const counted = active.filter((person) => !isWro(person));
  const countedIds = new Set(counted.map((person) => person.id));

  const covering = requests.filter((request) => request.start_date <= date && request.end_date >= date);
  const approvedIds = new Set(
    covering.filter((request) => request.status === "approved").map((request) => request.personnel_id),
  );
  const pendingIds = new Set(
    covering.filter((request) => request.status === "pending").map((request) => request.personnel_id),
  );

  const onLeave = [...approvedIds].filter((id) => countedIds.has(id)).length;
  // A pending request from someone already on approved leave doesn't change anything.
  const pending = [...pendingIds].filter((id) => countedIds.has(id) && !approvedIds.has(id)).length;
  const available = counted.length - onLeave;

  return {
    counted: counted.length,
    onLeave,
    pending,
    available,
    wro: active.length - counted.length,
    balance: available - MIN_DUTY_PERSONNEL,
    belowMinimum: available < MIN_DUTY_PERSONNEL,
  };
}
