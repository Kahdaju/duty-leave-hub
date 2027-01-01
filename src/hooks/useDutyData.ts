import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createLeaveRequest,
  createLeaveSlotOverride,
  createPersonnel,
  createPersonnelBulk,
  deleteLeaveRequest,
  deleteLeaveSlotOverride,
  deletePersonnel,
  fetchLeaveRequests,
  fetchLeaveSlotOverrides,
  fetchPersonnel,
  fetchRotation,
  reviewLeaveRequest,
  updateLeaveRequest,
  updatePersonnel,
  updateRotation,
} from "@/lib/api";
import type { LeaveRequestPatch, LeaveStatus, NewLeaveRequest, PersonnelInput } from "@/lib/types";
import type { RotationSettings } from "@/lib/rotation";

export const queryKeys = {
  personnel: ["dutyhub", "personnel"] as const,
  leaveRequests: ["dutyhub", "leave-requests"] as const,
  rotation: ["dutyhub", "rotation"] as const,
  slotOverrides: ["dutyhub", "slot-overrides"] as const,
};

/*
 * Data is fetched when a page needs it and again after any change (see the
 * mutations below). There is deliberately no background polling or automatic
 * retry: nothing keeps "spinning" on its own. To re-fetch by hand, use the
 * Try again button on the error banner or the reload button in the page.
 */

export function usePersonnel() {
  return useQuery({
    queryKey: queryKeys.personnel,
    queryFn: fetchPersonnel,
    staleTime: 30_000,
    retry: false,
  });
}

export function useLeaveRequests() {
  return useQuery({
    queryKey: queryKeys.leaveRequests,
    queryFn: fetchLeaveRequests,
    staleTime: 30_000,
    retry: false,
  });
}

export function useRotation() {
  return useQuery({
    queryKey: queryKeys.rotation,
    queryFn: fetchRotation,
    staleTime: 60_000,
    retry: false,
  });
}

/** Date-range changes to the number of leave slots per duty day. */
export function useLeaveSlotOverrides() {
  return useQuery({
    queryKey: queryKeys.slotOverrides,
    queryFn: fetchLeaveSlotOverrides,
    staleTime: 30_000,
    retry: false,
  });
}

export function useCreateLeaveSlotOverride() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: { start_date: string; end_date: string; max_slots: number }) =>
      createLeaveSlotOverride(input),
    onSuccess: () => invalidate([queryKeys.slotOverrides]),
  });
}

export function useDeleteLeaveSlotOverride() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deleteLeaveSlotOverride(id),
    onSuccess: () => invalidate([queryKeys.slotOverrides]),
  });
}

function useInvalidate() {
  const queryClient = useQueryClient();
  return (keys: readonly (readonly string[])[]) => {
    for (const queryKey of keys) {
      void queryClient.invalidateQueries({ queryKey });
    }
  };
}

export function useCreatePersonnel() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: PersonnelInput) => createPersonnel(input),
    onSuccess: () => invalidate([queryKeys.personnel]),
  });
}

export function useImportPersonnel() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (inputs: PersonnelInput[]) => createPersonnelBulk(inputs),
    onSuccess: () => invalidate([queryKeys.personnel]),
  });
}

export function useUpdatePersonnel() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<PersonnelInput> }) =>
      updatePersonnel(id, patch),
    onSuccess: () => invalidate([queryKeys.personnel]),
  });
}

export function useDeletePersonnel() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deletePersonnel(id),
    onSuccess: () => invalidate([queryKeys.personnel, queryKeys.leaveRequests]),
  });
}

export function useCreateLeaveRequest() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (input: NewLeaveRequest) => createLeaveRequest(input),
    onSuccess: () => invalidate([queryKeys.leaveRequests]),
  });
}

export function useReviewLeaveRequest() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({
      id,
      status,
      adminNote,
    }: {
      id: string;
      status: Exclude<LeaveStatus, "pending">;
      adminNote: string | null;
    }) => reviewLeaveRequest(id, status, adminNote),
    onSuccess: () => invalidate([queryKeys.leaveRequests]),
  });
}

/** Admin edit of an existing request (person, dates, notes, status). */
export function useUpdateLeaveRequest() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: LeaveRequestPatch }) =>
      updateLeaveRequest(id, patch),
    onSuccess: () => invalidate([queryKeys.leaveRequests]),
  });
}

export function useDeleteLeaveRequest() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => deleteLeaveRequest(id),
    onSuccess: () => invalidate([queryKeys.leaveRequests]),
  });
}

export function useUpdateRotation() {
  const invalidate = useInvalidate();
  return useMutation({
    mutationFn: (settings: RotationSettings) => updateRotation(settings),
    onSuccess: () => invalidate([queryKeys.rotation]),
  });
}
