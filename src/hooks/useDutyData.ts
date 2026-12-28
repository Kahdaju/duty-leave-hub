import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  createLeaveRequest,
  createPersonnel,
  deleteLeaveRequest,
  deletePersonnel,
  fetchLeaveRequests,
  fetchPersonnel,
  fetchRotation,
  reviewLeaveRequest,
  updatePersonnel,
  updateRotation,
} from "@/lib/api";
import type { LeaveStatus, NewLeaveRequest, PersonnelInput } from "@/lib/types";
import type { RotationSettings } from "@/lib/rotation";

export const queryKeys = {
  personnel: ["dutyhub", "personnel"] as const,
  leaveRequests: ["dutyhub", "leave-requests"] as const,
  rotation: ["dutyhub", "rotation"] as const,
};

/** Shared data refreshes quietly in the background so teams stay in sync. */
const REFRESH_MS = 60_000;

/**
 * Keep polling while things work, but stop once a fetch has failed — otherwise
 * a dead connection would keep firing timed-out requests every minute. A
 * successful retry (e.g. "Try again") restarts the polling.
 */
const refreshUnlessFailing = (query: { state: { status: string } }) =>
  query.state.status === "error" ? false : REFRESH_MS;

export function usePersonnel() {
  return useQuery({
    queryKey: queryKeys.personnel,
    queryFn: fetchPersonnel,
    staleTime: 30_000,
    refetchInterval: refreshUnlessFailing,
    retry: false,
  });
}

export function useLeaveRequests() {
  return useQuery({
    queryKey: queryKeys.leaveRequests,
    queryFn: fetchLeaveRequests,
    staleTime: 30_000,
    refetchInterval: refreshUnlessFailing,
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
