export interface Personnel {
  id: string;
  name: string;
  role: string | null;
  active: boolean;
  created_at: string;
}

export type LeaveStatus = "pending" | "approved" | "rejected";

export interface LeaveRequest {
  id: string;
  personnel_id: string;
  start_date: string;
  end_date: string;
  reason: string | null;
  status: LeaveStatus;
  admin_note: string | null;
  /** True when the person will be overseas during the leave. */
  going_overseas: boolean;
  /** Permission-to-leave (PTLS) dates — set only when going_overseas is true. */
  ptls_start_date: string | null;
  ptls_end_date: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface NewLeaveRequest {
  personnel_id: string;
  start_date: string;
  end_date: string;
  reason: string | null;
  going_overseas: boolean;
  ptls_start_date: string | null;
  ptls_end_date: string | null;
}

export interface PersonnelInput {
  name: string;
  role: string | null;
  active?: boolean;
}
