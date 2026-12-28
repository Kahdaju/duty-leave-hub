import { useMemo, useState } from "react";
import { useSeoMeta } from "@unhead/react";
import {
  Check,
  Inbox,
  Loader2,
  Plane,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { DbErrorAlert } from "@/components/DbErrorAlert";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { LeaveRequestButton } from "@/components/LeaveRequestDialog";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { SlowConnectionNote } from "@/components/SlowConnectionNote";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import {
  useDeleteLeaveRequest,
  useLeaveRequests,
  usePersonnel,
  useReviewLeaveRequest,
  useRotation,
} from "@/hooks/useDutyData";
import { useToast } from "@/hooks/useToast";
import {
  formatDateDMY,
  formatDateRange,
  formatDateShort,
  formatDateTime,
  todayString,
} from "@/lib/dates";
import { DEFAULT_ROTATION, dutyDatesInRange } from "@/lib/rotation";
import type { LeaveRequest, LeaveStatus, Personnel } from "@/lib/types";
import { cn, getInitials } from "@/lib/utils";

type Filter = "all" | LeaveStatus;

const FILTERS: { value: Filter; label: string; activeClass: string }[] = [
  { value: "all", label: "All", activeClass: "bg-primary text-primary-foreground shadow-xs" },
  {
    value: "pending",
    label: "Pending",
    activeClass: "bg-amber-500 text-amber-950 shadow-xs dark:bg-amber-400 dark:text-amber-950",
  },
  {
    value: "approved",
    label: "Approved",
    activeClass: "bg-emerald-600 text-white shadow-xs dark:bg-emerald-500 dark:text-emerald-950",
  },
  {
    value: "rejected",
    label: "Rejected",
    activeClass: "bg-rose-600 text-white shadow-xs dark:bg-rose-500",
  },
];

const STATUS_RANK: Record<LeaveStatus, number> = { pending: 0, approved: 1, rejected: 2 };

function ReviewDialog({
  request,
  person,
  target,
  dutyCount,
  onClose,
}: {
  request: LeaveRequest;
  person: Personnel | undefined;
  target: Exclude<LeaveStatus, "pending">;
  dutyCount: number;
  onClose: () => void;
}) {
  const review = useReviewLeaveRequest();
  const { toast } = useToast();
  const [note, setNote] = useState(request.admin_note ?? "");
  const [error, setError] = useState<string | null>(null);
  const approving = target === "approved";

  const handleConfirm = async () => {
    setError(null);
    try {
      await review.mutateAsync({ id: request.id, status: target, adminNote: note.trim() || null });
      toast({
        title: approving ? "Leave approved" : "Leave rejected",
        description: `${person?.name ?? "Request"} · ${formatDateRange(request.start_date, request.end_date)}`,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the review. Please try again.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{approving ? "Approve leave request" : "Reject leave request"}</DialogTitle>
          <DialogDescription>
            {person?.name ?? "Unknown"}{" "}
            <span className="text-muted-foreground">
              · {formatDateRange(request.start_date, request.end_date)} · {dutyCount} duty day
              {dutyCount === 1 ? "" : "s"}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-2">
          <Label htmlFor="review-note">
            {approving ? "Note for the record (optional)" : "Reason for rejection (optional)"}
          </Label>
          <Textarea
            id="review-note"
            value={note}
            maxLength={500}
            rows={3}
            placeholder={approving ? "e.g. Cover arranged with J. Berg" : "e.g. Too many people already off that day"}
            onChange={(event) => setNote(event.target.value)}
          />
          <p className="text-xs text-muted-foreground">Shown next to the request for everyone to see.</p>
        </div>

        {error && (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={review.isPending}>
            Cancel
          </Button>
          <Button
            variant={approving ? "default" : "destructive"}
            onClick={handleConfirm}
            disabled={review.isPending}
          >
            {review.isPending ? (
              <Loader2 className="animate-spin" aria-hidden />
            ) : approving ? (
              <Check aria-hidden />
            ) : (
              <X aria-hidden />
            )}
            {approving ? "Approve" : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function RequestCard({
  request,
  person,
  dutyDates,
  isAdmin,
  today,
}: {
  request: LeaveRequest;
  person: Personnel | undefined;
  dutyDates: string[];
  isAdmin: boolean;
  today: string;
}) {
  const [reviewTarget, setReviewTarget] = useState<Exclude<LeaveStatus, "pending"> | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useDeleteLeaveRequest();
  const { toast } = useToast();

  const name = person?.name ?? "Unknown person";
  const isUpcoming = request.end_date >= today;

  const handleDelete = async () => {
    try {
      await remove.mutateAsync(request.id);
      toast({ title: "Request deleted", description: `${name} · ${formatDateRange(request.start_date, request.end_date)}` });
      setConfirmDelete(false);
    } catch (error) {
      toast({
        title: "Could not delete the request",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  return (
    <article
      className={cn(
        "rounded-xl border bg-card p-4 shadow-xs transition-colors sm:p-5",
        request.status === "pending" && "border-amber-300/70 dark:border-amber-400/25",
        request.status === "approved" && "border-emerald-300/60 dark:border-emerald-400/20",
        !isUpcoming && "opacity-80",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span
            className="grid size-10 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-100 to-sky-100 text-sm font-semibold text-teal-900 dark:from-teal-400/20 dark:to-sky-400/10 dark:text-teal-100"
            aria-hidden
          >
            {getInitials(name)}
          </span>
          <div className="min-w-0">
            <p className="leading-tight font-semibold">
              {name}
              {person?.role && (
                <span className="font-normal text-muted-foreground"> · {person.role}</span>
              )}
            </p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {formatDateRange(request.start_date, request.end_date)}
            </p>
          </div>
        </div>
        <RequestStatusBadge status={request.status} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-1.5">
        {dutyDates.length === 0 ? (
          <span className="text-xs text-muted-foreground">No duty days in this range.</span>
        ) : (
          dutyDates.slice(0, 8).map((date) => (
            <span
              key={date}
              className="rounded-full border border-teal-700/20 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-900 dark:border-teal-300/20 dark:bg-teal-400/10 dark:text-teal-100"
            >
              {formatDateShort(date)}
            </span>
          ))
        )}
        {dutyDates.length > 8 && (
          <span className="text-xs font-medium text-muted-foreground">+{dutyDates.length - 8} more</span>
        )}
        {dutyDates.length > 0 && (
          <span className="ml-auto text-xs text-muted-foreground">
            {dutyDates.length} duty day{dutyDates.length === 1 ? "" : "s"}
          </span>
        )}
      </div>

      {request.reason && (
        <p className="mt-3 text-sm">
          <span className="font-medium text-foreground">Reason:</span>{" "}
          <span className="text-muted-foreground">{request.reason}</span>
        </p>
      )}
      {request.going_overseas && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-rose-900 dark:bg-rose-400/15 dark:text-rose-100">
            <Plane className="size-3.5" aria-hidden />
            Going overseas
          </span>
          {request.ptls_start_date && request.ptls_end_date && (
            <span className="text-muted-foreground">
              PTLS {formatDateDMY(request.ptls_start_date)} – {formatDateDMY(request.ptls_end_date)}
            </span>
          )}
        </p>
      )}
      {request.admin_note && (
        <p className="mt-1 text-sm">
          <span className="font-medium text-foreground">Admin note:</span>{" "}
          <span className="text-muted-foreground">{request.admin_note}</span>
        </p>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <p className="text-xs text-muted-foreground">
          Submitted {formatDateTime(request.created_at)}
          {request.reviewed_at ? ` · reviewed ${formatDateTime(request.reviewed_at)}` : ""}
        </p>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            {request.status !== "approved" && (
              <Button size="sm" onClick={() => setReviewTarget("approved")}>
                <Check aria-hidden />
                Approve
              </Button>
            )}
            {request.status !== "rejected" && (
              <Button
                size="sm"
                variant="outline"
                className="border-rose-300 text-rose-800 hover:bg-rose-50 hover:text-rose-900 dark:border-rose-400/30 dark:text-rose-200 dark:hover:bg-rose-400/10"
                onClick={() => setReviewTarget("rejected")}
              >
                <X aria-hidden />
                Reject
              </Button>
            )}
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={`Delete request from ${name}`}
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 />
            </Button>
          </div>
        )}
      </div>

      {reviewTarget && (
        <ReviewDialog
          request={request}
          person={person}
          target={reviewTarget}
          dutyCount={dutyDates.length}
          onClose={() => setReviewTarget(null)}
        />
      )}

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this leave request?</AlertDialogTitle>
            <AlertDialogDescription>
              {name} · {formatDateRange(request.start_date, request.end_date)}. This permanently removes the
              request and can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Keep it</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              disabled={remove.isPending}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {remove.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />}
              Delete request
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </article>
  );
}

const RequestsPage = () => {
  useSeoMeta({
    title: "Leave requests · Duty Leave Hub",
    description:
      "Browse duty leave requests, see which duty days each one covers, and approve or reject them as an admin.",
  });

  const today = todayString();
  const { isAdmin } = useAdminAuth();
  const personnelQuery = usePersonnel();
  const requestsQuery = useLeaveRequests();
  const rotationQuery = useRotation();

  const personnel = personnelQuery.data ?? [];
  const requests = requestsQuery.data ?? [];
  const rotation = rotationQuery.data ?? DEFAULT_ROTATION;

  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");

  const personById = useMemo(() => {
    const map = new Map<string, Personnel>();
    for (const person of personnel) map.set(person.id, person);
    return map;
  }, [personnel]);

  const dutyDatesById = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const request of requests) {
      map.set(request.id, dutyDatesInRange(request.start_date, request.end_date, rotation));
    }
    return map;
  }, [requests, rotation]);

  const searchTerm = search.trim().toLowerCase();

  const searched = useMemo(() => {
    return requests.filter((request) => {
      if (!searchTerm) return true;
      const name = personById.get(request.personnel_id)?.name.toLowerCase() ?? "";
      const role = personById.get(request.personnel_id)?.role?.toLowerCase() ?? "";
      return (
        name.includes(searchTerm) ||
        role.includes(searchTerm) ||
        (request.reason ?? "").toLowerCase().includes(searchTerm) ||
        request.start_date.includes(searchTerm)
      );
    });
  }, [requests, personById, searchTerm]);

  const counts = useMemo(
    () => ({
      all: searched.length,
      pending: searched.filter((r) => r.status === "pending").length,
      approved: searched.filter((r) => r.status === "approved").length,
      rejected: searched.filter((r) => r.status === "rejected").length,
    }),
    [searched],
  );

  const visible = useMemo(() => {
    const list = filter === "all" ? searched : searched.filter((r) => r.status === filter);
    return [...list].sort((a, b) => {
      const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
      if (rank !== 0) return rank;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [searched, filter]);

  const isLoading = personnelQuery.isLoading || requestsQuery.isLoading || rotationQuery.isLoading;
  const isFetching = personnelQuery.isFetching || requestsQuery.isFetching || rotationQuery.isFetching;
  const error = personnelQuery.error ?? requestsQuery.error ?? rotationQuery.error;

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-teal-700 uppercase dark:text-teal-300">
            Leave requests
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Requests</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            Anyone can file a request. Admins approve, reject or delete them — each request lists the duty days
            it would cover.
          </p>
        </div>
        <LeaveRequestButton size="lg">New request</LeaveRequestButton>
      </header>

      {error && (
        <DbErrorAlert
          title="Could not load requests"
          message={error instanceof Error ? error.message : null}
        />
      )}

      <SlowConnectionNote active={isLoading || isFetching} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap items-center gap-1.5 rounded-xl border bg-card p-1"
          role="group"
          aria-label="Filter requests by status"
        >
          {FILTERS.map((item) => {
            const active = filter === item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-pressed={active}
                onClick={() => setFilter(item.value)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                  active ? item.activeClass : "text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
              >
                {item.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-xs tabular-nums",
                    active ? "bg-black/10" : "bg-muted text-muted-foreground",
                  )}
                >
                  {counts[item.value]}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-72">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <Label htmlFor="request-search" className="sr-only">
            Search requests
          </Label>
          <Input
            id="request-search"
            type="search"
            value={search}
            placeholder="Search person, reason or date…"
            className="pl-9"
            onChange={(event) => setSearch(event.target.value)}
          />
        </div>
      </div>

      {isLoading ? (
        <div className="grid gap-4">
          {Array.from({ length: 3 }, (_, i) => (
            <Card key={i} className="gap-4">
              <CardHeader>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="grid gap-1.5">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3 w-28" />
                  </div>
                </div>
              </CardHeader>
              <CardContent className="grid gap-2">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/5" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <CardContent className="grid justify-items-center gap-3 px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
              <Inbox className="size-6" aria-hidden />
            </span>
            <p className="font-medium">
              {requests.length === 0 ? "No leave requests yet" : "No requests match these filters"}
            </p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {requests.length === 0
                ? "When someone needs a duty day off, they can file a request here and it will show up for admin review."
                : "Try a different status filter or clear the search."}
            </p>
            {(filter !== "all" || searchTerm) && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilter("all");
                  setSearch("");
                }}
              >
                Clear filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {visible.map((request) => (
            <RequestCard
              key={request.id}
              request={request}
              person={personById.get(request.personnel_id)}
              dutyDates={dutyDatesById.get(request.id) ?? []}

              isAdmin={isAdmin}
              today={today}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export default RequestsPage;
