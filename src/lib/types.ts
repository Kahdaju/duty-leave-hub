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
  created_at: string;
  reviewed_at: string | null;
}

export interface NewLeaveRequest {
  personnel_id: string;
  start_date: string;
  end_date: string;
  reason: string | null;
}

export interface PersonnelInput {
  name: string;
  role: string | null;
  active?: boolean;
}
