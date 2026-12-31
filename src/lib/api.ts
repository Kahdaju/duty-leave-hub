/**
 * Unified data access.
 *
 * Every call goes to Supabase when a project is connected, and to the
 * browser-local demo store otherwise. Callers never need to know which.
 *
 * All Supabase requests are bounded by a timeout so a slow or unreachable
 * project surfaces a clear error instead of leaving the UI spinning forever.
 */
import { getSupabase, isSupabaseConfigured } from "./supabase";
import { localBackend, readDemoRotation, writeDemoRotation } from "./localStore";
import { normalizeRotation, type RotationSettings } from "./rotation";
import type {
  LeaveRequest,
  LeaveSlotOverride,
  LeaveStatus,
  NewLeaveRequest,
  Personnel,
  PersonnelInput,
} from "./types";

/** How long a single Supabase request may take before we give up. */
export const REQUEST_TIMEOUT_MS = 10_000;

export const TIMEOUT_MESSAGE =
  "Supabase didn't answer within 10 seconds. Check your internet connection — an idle free project can take up to a minute to wake up — then press Try again.";

export function isDemoMode(): boolean {
  return !isSupabaseConfigured();
}

interface PostgrestResult {
  data: unknown;
  error: { message: string } | null;
}

/**
 * Await a Supabase query/mutation, rejecting with a clear message when the
 * project takes longer than REQUEST_TIMEOUT_MS to answer.
 */
async function run<T>(request: PromiseLike<PostgrestResult>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const { data, error } = await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(TIMEOUT_MESSAGE)), REQUEST_TIMEOUT_MS);
      }),
    ]);
    if (error) throw new Error(error.message);
    return data as T;
  } finally {
    if (timer) clearTimeout(timer);
  }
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
  const data = await run<Personnel[]>(supabase.from("personnel").select("*").order("name"));
  return data ?? [];
}

export async function createPersonnel(input: PersonnelInput): Promise<Personnel> {
  const name = input.name.trim();
  if (!name) throw new Error("A name is required.");
  const supabase = getSupabase();
  if (!supabase) return localBackend.createPersonnel({ ...input, name });
  requireAdmin();
  return run<Personnel>(
    supabase
      .from("personnel")
      .insert({ name, role: input.role?.trim() || null, active: input.active ?? true })
      .select("*")
      .single(),
  );
}

/** Insert several people at once (used by the CSV import). */
export async function createPersonnelBulk(inputs: PersonnelInput[]): Promise<Personnel[]> {
  const cleaned = inputs
    .map((input) => ({
      name: input.name.trim(),
      role: input.role?.trim() || null,
      active: input.active ?? true,
    }))
    .filter((input) => input.name.length > 0);
  if (cleaned.length === 0) return [];

  const supabase = getSupabase();
  if (!supabase) return localBackend.createPersonnelBulk(cleaned);
  requireAdmin();
  const data = await run<Personnel[]>(supabase.from("personnel").insert(cleaned).select("*"));
  return data ?? [];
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
  return run<Personnel>(
    supabase.from("personnel").update(changes).eq("id", id).select("*").single(),
  );
}

export async function deletePersonnel(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.deletePersonnel(id);
  requireAdmin();
  await run<null>(supabase.from("personnel").delete().eq("id", id));
}

/* ------------------------------------------------------------------ */
/* Leave requests                                                      */
/* ------------------------------------------------------------------ */

export async function fetchLeaveRequests(): Promise<LeaveRequest[]> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.fetchLeaveRequests();
  const data = await run<LeaveRequest[]>(
    supabase.from("leave_requests").select("*").order("created_at", { ascending: false }),
  );
  return data ?? [];
}

export async function createLeaveRequest(input: NewLeaveRequest): Promise<LeaveRequest> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.createLeaveRequest(input);
  // Status is always forced to "pending": this is also enforced by RLS.
  // The BEFORE INSERT trigger `enforce_leave_slots` then auto-rejects the row
  // (status = 'rejected' + a note) when a duty day it covers has no leave
  // slots left, so the row returned here already reflects that outcome.
  return run<LeaveRequest>(
    supabase
      .from("leave_requests")
      .insert({
        personnel_id: input.personnel_id,
        start_date: input.start_date,
        end_date: input.end_date,
        reason: input.reason?.trim() || null,
        status: "pending",
        going_overseas: input.going_overseas,
        ptls_start_date: input.going_overseas ? input.ptls_start_date : null,
        ptls_end_date: input.going_overseas ? input.ptls_end_date : null,
      })
      .select("*")
      .single(),
  );
}

export async function reviewLeaveRequest(
  id: string,
  status: Exclude<LeaveStatus, "pending">,
  adminNote: string | null,
): Promise<LeaveRequest> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.reviewLeaveRequest(id, status, adminNote);
  requireAdmin();
  return run<LeaveRequest>(
    supabase
      .from("leave_requests")
      .update({
        status,
        admin_note: adminNote?.trim() || null,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("*")
      .single(),
  );
}

export async function deleteLeaveRequest(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.deleteLeaveRequest(id);
  requireAdmin();
  await run<null>(supabase.from("leave_requests").delete().eq("id", id));
}

/* ------------------------------------------------------------------ */
/* Rotation settings                                                   */
/* ------------------------------------------------------------------ */

export async function fetchRotation(): Promise<RotationSettings> {
  const supabase = getSupabase();
  if (!supabase) return readDemoRotation();
  const data = await run<Partial<RotationSettings> | null>(
    supabase
      .from("rotation_settings")
      .select("*")
      .eq("id", 1)
      .maybeSingle(),
  );
  return normalizeRotation(data);
}

export async function updateRotation(settings: RotationSettings): Promise<RotationSettings> {
  const next = normalizeRotation(settings);
  const supabase = getSupabase();
  if (!supabase) {
    writeDemoRotation(next);
    return next;
  }
  requireAdmin();
  const data = await run<Partial<RotationSettings>>(
    supabase
      .from("rotation_settings")
      .upsert({ id: 1, ...next, updated_at: new Date().toISOString() })
      .select("*")
      .single(),
  );
  return normalizeRotation(data);
}

/* ------------------------------------------------------------------ */
/* Leave slot overrides (date-range changes to the slot limit)         */
/* ------------------------------------------------------------------ */

export async function fetchLeaveSlotOverrides(): Promise<LeaveSlotOverride[]> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.fetchLeaveSlotOverrides();
  try {
    const data = await run<LeaveSlotOverride[]>(
      supabase.from("leave_slot_overrides").select("*").order("start_date"),
    );
    return data ?? [];
  } catch (error) {
    // Before the slot-overrides migration has been run the table doesn't
    // exist yet — treat that as "no overrides" so the rest of the app works.
    const message = error instanceof Error ? error.message : "";
    if (/does not exist|schema cache|could not find the table/i.test(message)) return [];
    throw error;
  }
}

export async function createLeaveSlotOverride(input: {
  start_date: string;
  end_date: string;
  max_slots: number;
}): Promise<LeaveSlotOverride> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.createLeaveSlotOverride(input);
  requireAdmin();
  return run<LeaveSlotOverride>(
    supabase
      .from("leave_slot_overrides")
      .insert({
        start_date: input.start_date,
        end_date: input.end_date,
        max_slots: input.max_slots,
      })
      .select("*")
      .single(),
  );
}

export async function deleteLeaveSlotOverride(id: string): Promise<void> {
  const supabase = getSupabase();
  if (!supabase) return localBackend.deleteLeaveSlotOverride(id);
  requireAdmin();
  await run<null>(supabase.from("leave_slot_overrides").delete().eq("id", id));
}
