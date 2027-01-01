/**
 * Local demo backend.
 *
 * When no Supabase project is connected the app stores everything in this
 * browser's localStorage so it remains fully usable for trying it out. Data
 * lives only on this device and is never synced.
 */
import { autoRejectNote, fullDutyDates, makeSlotLimit } from "./leaveSlots";
import {
  DEFAULT_ROTATION,
  dutyDatesInRange,
  normalizeRotation,
  type RotationSettings,
} from "./rotation";
import type {
  LeaveRequest,
  LeaveRequestPatch,
  LeaveSlotOverride,
  LeaveStatus,
  NewLeaveRequest,
  Personnel,
  PersonnelInput,
} from "./types";

const PERSONNEL_KEY = "dutyhub.demo.personnel";
const REQUESTS_KEY = "dutyhub.demo.requests";
const ROTATION_KEY = "dutyhub.demo.rotation";
const SLOT_OVERRIDES_KEY = "dutyhub.demo.slot-overrides";

/** The rotation + leave-slot settings stored for demo mode. */
export function readDemoRotation(): RotationSettings {
  try {
    const raw = localStorage.getItem(ROTATION_KEY);
    return raw ? normalizeRotation(JSON.parse(raw) as Partial<RotationSettings>) : DEFAULT_ROTATION;
  } catch {
    return DEFAULT_ROTATION;
  }
}

export function writeDemoRotation(settings: RotationSettings): void {
  localStorage.setItem(ROTATION_KEY, JSON.stringify(normalizeRotation(settings)));
}

function read<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function write<T>(key: string, value: T[]): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function seedIfEmpty(): void {
  if (localStorage.getItem(PERSONNEL_KEY) === null) {
    const now = new Date().toISOString();
    const people: Personnel[] = [
      "Alex Rivera|Team Lead",
      "Priya Nair|Senior Operator",
      "Daniel Okafor|Operator",
      "Mei Tanaka|Operator",
      "Sofia Almeida|Dispatcher",
      "Jonas Berg|Operator",
    ].map((entry) => {
      const [name, role] = entry.split("|");
      return { id: uid(), name, role, active: true, created_at: now };
    });
    write(PERSONNEL_KEY, people);

    const requests: LeaveRequest[] = [
      {
        id: uid(),
        personnel_id: people[0].id,
        start_date: "2027-01-05",
        end_date: "2027-01-05",
        reason: "Family event",
        status: "pending",
        admin_note: null,
        going_overseas: true,
        ptls_start_date: "2027-01-04",
        ptls_end_date: "2027-01-10",
        created_at: now,
        reviewed_at: null,
      },
      {
        id: uid(),
        personnel_id: people[1].id,
        start_date: "2027-01-02",
        end_date: "2027-01-02",
        reason: "Medical appointment",
        status: "approved",
        admin_note: "Cover arranged.",
        going_overseas: false,
        ptls_start_date: null,
        ptls_end_date: null,
        created_at: now,
        reviewed_at: now,
      },
    ];
    write(REQUESTS_KEY, requests);
  }
}

function sortByName(people: Personnel[]): Personnel[] {
  return [...people].sort((a, b) => a.name.localeCompare(b.name));
}

function sortByDate(requests: LeaveRequest[]): LeaveRequest[] {
  return [...requests].sort((a, b) => b.created_at.localeCompare(a.created_at));
}

export const localBackend = {
  isConfigured: true,

  async fetchPersonnel(): Promise<Personnel[]> {
    seedIfEmpty();
    return sortByName(read<Personnel>(PERSONNEL_KEY));
  },

  async createPersonnel(input: PersonnelInput): Promise<Personnel> {
    seedIfEmpty();
    const people = read<Personnel>(PERSONNEL_KEY);
    const person: Personnel = {
      id: uid(),
      name: input.name.trim(),
      role: input.role?.trim() || null,
      active: input.active ?? true,
      created_at: new Date().toISOString(),
    };
    write(PERSONNEL_KEY, [...people, person]);
    return person;
  },

  async createPersonnelBulk(inputs: PersonnelInput[]): Promise<Personnel[]> {
    seedIfEmpty();
    const people = read<Personnel>(PERSONNEL_KEY);
    const now = new Date().toISOString();
    const created: Personnel[] = inputs
      .filter((input) => input.name.trim().length > 0)
      .map((input) => ({
        id: uid(),
        name: input.name.trim(),
        role: input.role?.trim() || null,
        active: input.active ?? true,
        created_at: now,
      }));
    write(PERSONNEL_KEY, [...people, ...created]);
    return created;
  },

  async updatePersonnel(id: string, patch: Partial<PersonnelInput>): Promise<Personnel> {
    const people = read<Personnel>(PERSONNEL_KEY);
    const index = people.findIndex((p) => p.id === id);
    if (index === -1) throw new Error("Personnel member not found.");
    const updated: Personnel = {
      ...people[index],
      ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
      ...(patch.role !== undefined ? { role: patch.role?.trim() || null } : {}),
      ...(patch.active !== undefined ? { active: patch.active } : {}),
    };
    people[index] = updated;
    write(PERSONNEL_KEY, people);
    return updated;
  },

  async deletePersonnel(id: string): Promise<void> {
    write(
      PERSONNEL_KEY,
      read<Personnel>(PERSONNEL_KEY).filter((p) => p.id !== id),
    );
    write(
      REQUESTS_KEY,
      read<LeaveRequest>(REQUESTS_KEY).filter((r) => r.personnel_id !== id),
    );
  },

  async fetchLeaveRequests(): Promise<LeaveRequest[]> {
    seedIfEmpty();
    return sortByDate(read<LeaveRequest>(REQUESTS_KEY));
  },

  async createLeaveRequest(input: NewLeaveRequest): Promise<LeaveRequest> {
    seedIfEmpty();
    const requests = read<LeaveRequest>(REQUESTS_KEY);
    const now = new Date().toISOString();

    // Mirror the database rule (enforce_leave_slots trigger): if any duty day
    // in the requested range already has all of its leave slots taken, the
    // request is stored as rejected with an explanatory note.
    const rotation = readDemoRotation();
    const overrides = read<LeaveSlotOverride>(SLOT_OVERRIDES_KEY);
    const limit = makeSlotLimit(rotation, overrides);
    const dutyDates = dutyDatesInRange(input.start_date, input.end_date, rotation);
    const fullDates = fullDutyDates(dutyDates, requests, limit);
    const autoRejected = fullDates.length > 0;

    const request: LeaveRequest = {
      id: uid(),
      personnel_id: input.personnel_id,
      start_date: input.start_date,
      end_date: input.end_date,
      reason: input.reason?.trim() || null,
      status: autoRejected ? "rejected" : "pending",
      admin_note: autoRejected ? autoRejectNote(fullDates) : null,
      going_overseas: input.going_overseas,
      ptls_start_date: input.going_overseas ? input.ptls_start_date : null,
      ptls_end_date: input.going_overseas ? input.ptls_end_date : null,
      created_at: now,
      reviewed_at: autoRejected ? now : null,
    };
    write(REQUESTS_KEY, [...requests, request]);
    return request;
  },

  async reviewLeaveRequest(
    id: string,
    status: Exclude<LeaveStatus, "pending">,
    adminNote: string | null,
  ): Promise<LeaveRequest> {
    const requests = read<LeaveRequest>(REQUESTS_KEY);
    const index = requests.findIndex((r) => r.id === id);
    if (index === -1) throw new Error("Leave request not found.");
    const updated: LeaveRequest = {
      ...requests[index],
      status,
      admin_note: adminNote?.trim() || null,
      reviewed_at: new Date().toISOString(),
    };
    requests[index] = updated;
    write(REQUESTS_KEY, requests);
    return updated;
  },

  async updateLeaveRequest(id: string, patch: LeaveRequestPatch): Promise<LeaveRequest> {
    const requests = read<LeaveRequest>(REQUESTS_KEY);
    const index = requests.findIndex((r) => r.id === id);
    if (index === -1) throw new Error("Leave request not found.");

    const overseasTouched =
      patch.going_overseas !== undefined ||
      patch.ptls_start_date !== undefined ||
      patch.ptls_end_date !== undefined;
    const overseas = patch.going_overseas ?? false;

    const updated: LeaveRequest = {
      ...requests[index],
      ...(patch.personnel_id !== undefined ? { personnel_id: patch.personnel_id } : {}),
      ...(patch.start_date !== undefined ? { start_date: patch.start_date } : {}),
      ...(patch.end_date !== undefined ? { end_date: patch.end_date } : {}),
      ...(patch.reason !== undefined ? { reason: patch.reason?.trim() || null } : {}),
      ...(patch.admin_note !== undefined ? { admin_note: patch.admin_note?.trim() || null } : {}),
      ...(patch.status !== undefined
        ? {
            status: patch.status,
            reviewed_at: patch.status === "pending" ? null : new Date().toISOString(),
          }
        : {}),
      ...(overseasTouched
        ? {
            going_overseas: overseas,
            ptls_start_date: overseas ? patch.ptls_start_date ?? null : null,
            ptls_end_date: overseas ? patch.ptls_end_date ?? null : null,
          }
        : {}),
    };
    requests[index] = updated;
    write(REQUESTS_KEY, requests);
    return updated;
  },

  async deleteLeaveRequest(id: string): Promise<void> {
    write(
      REQUESTS_KEY,
      read<LeaveRequest>(REQUESTS_KEY).filter((r) => r.id !== id),
    );
  },

  async fetchLeaveSlotOverrides(): Promise<LeaveSlotOverride[]> {
    return read<LeaveSlotOverride>(SLOT_OVERRIDES_KEY).sort((a, b) =>
      a.start_date.localeCompare(b.start_date),
    );
  },

  async createLeaveSlotOverride(input: {
    start_date: string;
    end_date: string;
    max_slots: number;
  }): Promise<LeaveSlotOverride> {
    const overrides = read<LeaveSlotOverride>(SLOT_OVERRIDES_KEY);
    const override: LeaveSlotOverride = {
      id: uid(),
      start_date: input.start_date,
      end_date: input.end_date,
      max_slots: input.max_slots,
      created_at: new Date().toISOString(),
    };
    write(SLOT_OVERRIDES_KEY, [...overrides, override]);
    return override;
  },

  async deleteLeaveSlotOverride(id: string): Promise<void> {
    write(
      SLOT_OVERRIDES_KEY,
      read<LeaveSlotOverride>(SLOT_OVERRIDES_KEY).filter((o) => o.id !== id),
    );
  },

  resetDemoData(): void {
    localStorage.removeItem(PERSONNEL_KEY);
    localStorage.removeItem(REQUESTS_KEY);
    seedIfEmpty();
  },
};
