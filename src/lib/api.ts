/**
 * Unified data access.
 *
 * Every call goes to Supabase when a project is connected, and to the
 * browser-local demo store otherwise. Callers never need to know which.
 */
import { getSupabase, isSupabaseConfigured } from "./supabase";
import { localBackend } from "./localStore";
import { DEFAULT_ROTATION, type RotationSettings } from "./rotation";
import type {
  LeaveRequest,
  LeaveStatus,
  NewLeaveRequest,
  Personnel,
  PersonnelInput,
} from "./types";

export function isDemoMode(): boolean {
  return !isSupabaseConfigured();
}

function requireAdmin(): void {
  // Row level security is the real guard in Supabase; this just gives a
  // friendlier message when the browser has no admin session.
  if (!isSupabaseConfigured()) return;
  const raw = localStorage.getItem("dutyhub-auth");
  if (!raw) throw new Error("Admin sign-in is required for this action.");
}

/* ------------------------------------------------------------------ */
/* Personnel                                                           */
/* ------------------------------------------------------------------ */

export async function fetchPersonnel(): Promise<Personnel[]> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.fetchPersonnel();
  const { data, error } = await supabase.from("personnel").select("*").order("name");
  if (error) throw new Error(error.message);
  return (data ?? []) as Personnel[];
}

export async function createPersonnel(input: PersonnelInput): Promise<Personnel> {
  const name = input.name.trim();
  if (!name) throw new Error("A name is required.");
  const supabase = getSupabase();
  if (!supabase) return localBackend.createPersonnel({ ...input, name });
  requireAdmin();
  const { data, error } = await supabase
    .from("personnel")
    .insert({ name, role: input.role?.trim() || null, active: input.active ?? true })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Personnel;
}

export async function updatePersonnel(
  id: string,
  patch: Partial<PersonnelInput>,
): Promise<Personnel> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.updatePersonnel(id, patch);
  requireAdmin();
  const changes: Record<string, unknown> = {};
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw new Error("A name is required.");
    changes.name = name;
  }
  if (patch.role !== undefined) changes.role = patch.role?.trim() || null;
  if (patch.active !== undefined) changes.active = patch.active;
  const { data, error } = await supabase
    .from("personnel")
    .update(changes)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as Personnel;
}

export async function deletePersonnel(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.deletePersonnel(id);
  requireAdmin();
  const { error } = await supabase.from("personnel").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/* ------------------------------------------------------------------ */
/* Leave requests                                                      */
/* ------------------------------------------------------------------ */

export async function fetchLeaveRequests(): Promise<LeaveRequest[]> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.fetchLeaveRequests();
  const { data, error } = await supabase
    .from("leave_requests")
    .select("*")
    .order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as LeaveRequest[];
}

export async function createLeaveRequest(input: NewLeaveRequest): Promise<LeaveRequest> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.createLeaveRequest(input);
  // Status is always forced to "pending": this is also enforced by RLS.
  const { data, error } = await supabase
    .from("leave_requests")
    .insert({
      personnel_id: input.personnel_id,
      start_date: input.start_date,
      end_date: input.end_date,
      reason: input.reason?.trim() || null,
      status: "pending",
    })
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as LeaveRequest;
}

export async function reviewLeaveRequest(
  id: string,
  status: Exclude<LeaveStatus, "pending">,
  adminNote: string | null,
): Promise<LeaveRequest> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.reviewLeaveRequest(id, status, adminNote);
  requireAdmin();
  const { data, error } = await supabase
    .from("leave_requests")
    .update({
      status,
      admin_note: adminNote?.trim() || null,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new Error(error.message);
  return data as LeaveRequest;
}

export async function deleteLeaveRequest(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.deleteLeaveRequest(id);
  requireAdmin();
  const { error } = await supabase.from("leave_requests").delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/* ------------------------------------------------------------------ */
/* Rotation settings                                                   */
/* ------------------------------------------------------------------ */

function normalizeRotation(row: Partial<RotationSettings> | null | undefined): RotationSettings {
  const anchor = row?.anchor_date;
  const on = Number(row?.on_days);
  const off = Number(row?.off_days);
  return {
    anchor_date: typeof anchor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(anchor)
      ? anchor
      : DEFAULT_ROTATION.anchor_date,
    on_days: Number.isFinite(on) && on >= 1 ? Math.min(Math.floor(on), 14) : DEFAULT_ROTATION.on_days,
    off_days: Number.isFinite(off) && off >= 1 ? Math.min(Math.floor(off), 28) : DEFAULT_ROTATION.off_days,
  };
}

export async function fetchRotation(): Promise<RotationSettings> {
  const supabase = getSupabase();
  if (!supabase) {
    try {
      const raw = localStorage.getItem("dutyhub.demo.rotation");
      return raw ? normalizeRotation(JSON.parse(raw) as Partial<RotationSettings>) : DEFAULT_ROTATION;
    } catch {
      return DEFAULT_ROTATION;
    }
  }
  const { data, error } = await supabase
    .from("rotation_settings")
    .select("anchor_date, on_days, off_days")
    .eq("id", 1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return normalizeRotation(data as Partial<RotationSettings> | null);
}

export async function updateRotation(settings: RotationSettings): Promise<RotationSettings> {
  const next = normalizeRotation(settings);
  const supabase = getSupabase();
  if (!supabase) {
    localStorage.setItem("dutyhub.demo.rotation", JSON.stringify(next));
    return next;
  }
  requireAdmin();
  const { data, error } = await supabase
    .from("rotation_settings")
    .upsert({ id: 1, ...next, updated_at: new Date().toISOString() })
    .select("anchor_date, on_days, off_days")
    .single();
  if (error) throw new Error(error.message);
  return normalizeRotation(data as Partial<RotationSettings>);
}
