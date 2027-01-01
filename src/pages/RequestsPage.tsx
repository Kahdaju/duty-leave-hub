import { useMemo, useState } from "react";
import { useSeoMeta } from "@unhead/react";
import {
  Check,
  Inbox,
  Loader2,
  Pencil,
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
import { Card, CardContent } from "@/components/ui/card";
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
import { DbErrorAlert } from "@/components/DbErrorAlert";
import { LeaveEditDialog } from "@/components/LeaveEditDialog";
import { LeaveRequestButton } from "@/components/LeaveRequestDialog";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { SlowConnectionNote } from "@/components/SlowConnectionNote";
import {
  useDeleteLeaveRequest,
  useLeaveRequests,
  usePersonnel,
  useReviewLeaveRequest,
  useRotation,
} from "@/hooks/useDutyData";
import { useToast } from "@/hooks/useToast";
import {
  addDays,
  formatDateDMY,
  formatDateRange,
  formatMonthTitle,
  todayString,
} from "@/lib/dates";
import { DEFAULT_ROTATION, dutyDatesInRange } from "@/lib/rotation";
import { isWro } from "@/lib/dutyStrength";
import type { LeaveRequest, LeaveStatus, Personnel } from "@/lib/types";
import { cn } from "@/lib/utils";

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
const DOT_TONE: Record<LeaveStatus, string> = {
  pending: "bg-amber-500",
  approved: "bg-emerald-500",
  rejected: "bg-rose-500",
};

/** Unpadded copy of a date, e.g. "05/01/2027" -> "5/1/2027", for forgiving search. */
function dateVariants(iso: string): string[] {
  const [, month, day] = iso.split("-");
  return [iso, `${Number(day)}/${Number(month)}/${iso.slice(0, 4)}`, formatDateDMY(iso)];
}

function Row({
  request,
  person,
  dutyDates,
}: {
  request: LeaveRequest;
  person: Personnel | undefined;
  dutyDates: string[];
}) {
  const [reviewTarget, setReviewTarget] = useState<Exclude<LeaveStatus, "pending"> | null>(null);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const remove = useDeleteLeaveRequest();
  const { toast } = useToast();

  const name = person?.name ?? "Unknown person";

  const handleDelete = async () => {
    try {
      await remove.mutateAsync(request.id);
      toast({
        title: "Request deleted",
        description: `${name} · ${dutyDates.length} duty day${dutyDates.length === 1 ? "" : "s"}`,
      });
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
    <>
      <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className={cn("size-2 shrink-0 rounded-full", DOT_TONE[request.status])} aria-hidden />
            <p className="text-sm font-medium">
              {name}
              {person?.role && !isWro(person) && (
                <span className="font-normal text-muted-foreground"> · {person.role}</span>
              )}
              {person && isWro(person) && (
                <span
                  title="WRO — not counted towards the 24-person minimum"
                  className="ml-1.5 rounded-full bg-sky-100 px-1.5 py-0.5 align-middle text-[10px] font-semibold tracking-wide text-sky-900 uppercase dark:bg-sky-400/15 dark:text-sky-100"
                >
                  WRO
                </span>
              )}
            </p>
            <RequestStatusBadge status={request.status} />
          </div>

          <p className="mt-0.5 text-sm text-muted-foreground">
            {formatDateRange(request.start_date, request.end_date)} ·{" "}
            {dutyDates.length} duty day{dutyDates.length === 1 ? "" : "s"}
          </p>

          {(request.reason || request.admin_note || request.going_overseas) && (
            <p className="mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
              {request.reason && <span>{request.reason}</span>}
              {request.going_overseas && (
                <span className="text-rose-800 dark:text-rose-200">
                  Going overseas
                  {request.ptls_start_date && request.ptls_end_date
                    ? ` · PTLS ${formatDateDMY(request.ptls_start_date)} – ${formatDateDMY(request.ptls_end_date)}`
                    : ""}
                </span>
              )}
              {request.admin_note && <span>Admin: {request.admin_note}</span>}
            </p>
          )}
        </div>

        {/* Admin actions stay in one compact group so the list stays dense */}
        <div className="flex shrink-0 items-center gap-1">
          {request.status !== "approved" && (
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={`Approve leave for ${name}`}
              title="Approve"
              onClick={() => setReviewTarget("approved")}
            >
              <Check />
            </Button>
          )}
          {request.status !== "rejected" && (
            <Button
              size="icon-sm"
              variant="outline"
              aria-label={`Reject leave for ${name}`}
              title="Reject"
              className="hover:border-rose-300 hover:text-rose-800 dark:hover:text-rose-200"
              onClick={() => setReviewTarget("rejected")}
            >
              <X />
            </Button>
          )}
          <Button
            size="icon-sm"
            variant="outline"
            aria-label={`Edit leave for ${name}`}
            title="Edit"
            onClick={() => setEditing(true)}
          >
            <Pencil />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={`Delete request from ${name}`}
            title="Delete"
            className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2 />
          </Button>
        </div>
      </li>

      {reviewTarget && (
        <ReviewDialog
          request={request}
          person={person}
          target={reviewTarget}
          onClose={() => setReviewTarget(null)}
        />
      )}

      {editing && <LeaveEditDialog request={request} onClose={() => setEditing(false)} />}

      <AlertDialog open={confirmDelete} onOpenChange={(open) => !open && setConfirmDelete(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this leave request?</AlertDialogTitle>
            <AlertDialogDescription>
              {name} · {formatDateRange(request.start_date, request.end_date)}. This permanently removes
              the request and can't be undone.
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
    </>
  );
}

function ReviewDialog({
  request,
  person,
  target,
  onClose,
}: {
  request: LeaveRequest;
  person: Personnel | undefined;
  target: Exclude<LeaveStatus, "pending">;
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
            {person?.name ?? "Unknown"} · {formatDateRange(request.start_date, request.end_date)}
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
            placeholder={approving ? "e.g. Cover arranged" : "e.g. Too many people already off that day"}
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
          <Button variant={approving ? "default" : "destructive"} onClick={handleConfirm} disabled={review.isPending}>
            {review.isPending ? <Loader2 className="animate-spin" aria-hidden /> : approving ? <Check aria-hidden /> : <X aria-hidden />}
            {approving ? "Approve" : "Reject"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const RequestsPage = () => {
  useSeoMeta({
    title: "Leave requests · Duty Leave Hub",
    description:
      "Browse duty leave requests by month, search by name or duty date, edit a leave and approve or reject it.",
  });

  const today = todayString();
  const personnelQuery = usePersonnel();
  const requestsQuery = useLeaveRequests();
  const rotationQuery = useRotation();

  const personnel = personnelQuery.data ?? [];
  const requests = requestsQuery.data ?? [];
  const rotation = rotationQuery.data ?? DEFAULT_ROTATION;

  const currentMonth = today.slice(0, 7);
  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [monthScope, setMonthScope] = useState(currentMonth);

  const personById = useMemo(() => {
    const map = new Map<string, Personnel>();
    for (const person of personnel) map.set(person.id, person);
    return map;
  }, [personnel]);

  // Duty days each request covers (also used to search by date).
  const dutyDatesById = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const request of requests) {
      map.set(request.id, dutyDatesInRange(request.start_date, request.end_date, rotation));
    }
    return map;
  }, [requests, rotation]);

  // Months touched by any request, newest first, with the current month always listed.
  // Stepping by ~15 days guarantees every month between a request's start and end is seen.
  const months = useMemo(() => {
    const keys = new Set<string>([currentMonth]);
    for (const request of requests) {
      let cursor = request.start_date;
      for (;;) {
        keys.add(cursor.slice(0, 7));
        if (cursor >= request.end_date) break;
        const stepped = addDays(cursor, 15);
        cursor = stepped > request.end_date ? request.end_date : stepped;
      }
    }
    return [...keys].sort((a, b) => b.localeCompare(a));
  }, [requests, currentMonth]);

  // Which months each request touches (for the month filter).
  const requestMonths = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const request of requests) {
      const keys = new Set<string>([request.start_date.slice(0, 7)]);
      for (const date of dutyDatesById.get(request.id) ?? []) keys.add(date.slice(0, 7));
      keys.add(request.end_date.slice(0, 7));
      map.set(request.id, keys);
    }
    return map;
  }, [requests, dutyDatesById]);

  const term = search.trim().toLowerCase();

  /** Matches a request against the search box: name, role, reason, notes, status and dates. */
  const haystackById = useMemo(() => {
    const map = new Map<string, string>();
    for (const request of requests) {
      const person = personById.get(request.personnel_id);
      const dates = [request.start_date, request.end_date, ...(dutyDatesById.get(request.id) ?? [])];
      const parts: string[] = [
        person?.name ?? "",
        person?.role ?? "",
        request.reason ?? "",
        request.admin_note ?? "",
        request.status,
        request.going_overseas ? "going overseas ptls" : "",
      ];
      for (const date of dates) parts.push(...dateVariants(date));
      map.set(request.id, parts.join(" ").toLowerCase());
    }
    return map;
  }, [requests, personById, dutyDatesById]);

  const searched = useMemo(() => {
    return requests.filter((request) => {
      if (!term) return true;
      return (haystackById.get(request.id) ?? "").includes(term);
    });
  }, [requests, term, haystackById]);

  const scoped = useMemo(() => {
    if (monthScope === "all") return searched;
    return searched.filter((request) => requestMonths.get(request.id)?.has(monthScope));
  }, [searched, monthScope, requestMonths]);

  const counts = useMemo(
    () => ({
      all: scoped.length,
      pending: scoped.filter((r) => r.status === "pending").length,
      approved: scoped.filter((r) => r.status === "approved").length,
      rejected: scoped.filter((r) => r.status === "rejected").length,
    }),
    [scoped],
  );

  const visible = useMemo(() => {
    const list = filter === "all" ? scoped : scoped.filter((r) => r.status === filter);
    return [...list].sort((a, b) => {
      const rank = STATUS_RANK[a.status] - STATUS_RANK[b.status];
      if (rank !== 0) return rank;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [scoped, filter]);

  const hasActiveFilters = filter !== "all" || search.trim() !== "" || monthScope !== currentMonth;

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
            One compact row per request — approve, reject, edit or delete it here. Edit a leave even after it
            has been approved when plans change.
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

      {/* Controls ---------------------------------------------------------- */}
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

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative">
            <Label htmlFor="month-scope" className="sr-only">
              Show requests from
            </Label>
            <select
              id="month-scope"
              value={monthScope}
              onChange={(event) => setMonthScope(event.target.value)}
              className="h-9 min-w-40 rounded-md border border-input bg-background px-3 pr-8 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 dark:bg-input/30"
            >
              <option value="">All months</option>
              {months.map((key) => {
                const [year, month] = key.split("-").map(Number);
                return (
                  <option key={key} value={key}>
                    {formatMonthTitle(year, month - 1)}
                    {key === currentMonth ? " (current)" : ""}
                  </option>
                );
              })}
            </select>
          </div>

          <div className="relative min-w-52 flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Label htmlFor="request-search" className="sr-only">
              Search requests by name or duty date
            </Label>
            <Input
              id="request-search"
              type="search"
              value={search}
              placeholder="Name or duty date (e.g. 05/01/2027)"
              className="pl-9"
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>
      </div>

      {/* The list ----------------------------------------------------------- */}
      {isLoading ? (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
          <Skeleton className="h-16 w-full" />
        </div>
      ) : visible.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <CardContent className="grid justify-items-center gap-3 px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
              <Inbox className="size-6" aria-hidden />
            </span>
            <p className="font-medium">{requests.length === 0 ? "No leave requests yet" : "Nothing matches these filters"}</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {requests.length === 0
                ? "When someone needs a duty day off, they can file a request here and it will show up for admin review."
                : monthScope === ""
                  ? "Try another status filter or clear the search."
                  : "Pick “All months” in the month selector to see requests from other periods."}
            </p>
            {hasActiveFilters && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setFilter("all");
                  setSearch("");
                  setMonthScope(currentMonth);
                }}
              >
                Clear filters
              </Button>
            )}
          </CardContent>
        </Card>
      ) : (
        <section
          aria-label="Leave requests"
          className="overflow-hidden rounded-xl border bg-card"
        >
          <ul className="divide-y">
            {visible.map((request) => (
              <Row
                key={request.id}
                request={request}
                person={personById.get(request.personnel_id)}
                dutyDates={dutyDatesById.get(request.id) ?? []}
              />
            ))}
          </ul>
          <p className="border-t bg-muted/40 px-4 py-2.5 text-xs text-muted-foreground sm:px-6">
            {visible.length} of {requests.length} request{requests.length === 1 ? "" : "s"}
            {monthScope === "" ? " (all months)" : ""}
          </p>
        </section>
      )}
    </div>
  );
};

export default RequestsPage;
