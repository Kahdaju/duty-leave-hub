import { useMemo, useState } from "react";
import { useSeoMeta } from "@unhead/react";
import { Loader2, Pencil, Trash2, Upload, UserRoundPlus, UserRoundX, Users } from "lucide-react";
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
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { PersonnelFormDialog } from "@/components/PersonnelFormDialog";
import { PersonnelImportDialog } from "@/components/PersonnelImportDialog";
import { SlowConnectionNote } from "@/components/SlowConnectionNote";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import {
  useDeletePersonnel,
  useLeaveRequests,
  usePersonnel,
  useRotation,
  useUpdatePersonnel,
} from "@/hooks/useDutyData";
import { useToast } from "@/hooks/useToast";
import { todayString } from "@/lib/dates";
import { DEFAULT_ROTATION, dutyDatesInRange } from "@/lib/rotation";
import type { Personnel } from "@/lib/types";
import { cn, getInitials } from "@/lib/utils";

interface PersonStats {
  approvedDaysAhead: number;
  pending: number;
  requests: number;
}

type FormTarget = { mode: "new" } | { mode: "edit"; person: Personnel };

const PersonnelPage = () => {
  useSeoMeta({
    title: "Personnel · Duty Leave Hub",
    description: "The duty roster: who is on the team, their role, and how much leave they have booked or pending.",
  });

  const today = todayString();
  const { isAdmin, ready } = useAdminAuth();
  const personnelQuery = usePersonnel();
  const requestsQuery = useLeaveRequests();
  const rotationQuery = useRotation();

  const personnel = personnelQuery.data ?? [];
  const requests = requestsQuery.data ?? [];
  const rotation = rotationQuery.data ?? DEFAULT_ROTATION;

  const updatePersonnel = useUpdatePersonnel();
  const deletePersonnel = useDeletePersonnel();
  const { toast } = useToast();

  const [formTarget, setFormTarget] = useState<FormTarget | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Personnel | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const sorted = useMemo(
    () =>
      [...personnel].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.name.localeCompare(b.name);
      }),
    [personnel],
  );

  const statsById = useMemo(() => {
    const map = new Map<string, PersonStats>();
    for (const person of personnel) {
      map.set(person.id, { approvedDaysAhead: 0, pending: 0, requests: 0 });
    }
    for (const request of requests) {
      const stats = map.get(request.personnel_id);
      if (!stats) continue;
      stats.requests += 1;
      if (request.status === "pending") stats.pending += 1;
      if (request.status === "approved" && request.end_date >= today) {
        stats.approvedDaysAhead += dutyDatesInRange(request.start_date, request.end_date, rotation).filter(
          (date) => date >= today,
        ).length;
      }
    }
    return map;
  }, [personnel, requests, rotation, today]);

  const requestCountFor = (id: string) => requests.filter((r) => r.personnel_id === id).length;

  const handleToggleActive = async (person: Personnel, next: boolean) => {
    try {
      await updatePersonnel.mutateAsync({ id: person.id, patch: { active: next } });
      toast({
        title: next ? `${person.name} is active` : `${person.name} is now inactive`,
        description: next
          ? "They can be picked for new leave requests again."
          : "Their history stays, but they can't be picked for new requests.",
      });
    } catch (error) {
      toast({
        title: "Could not update the roster",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const count = requestCountFor(deleteTarget.id);
    try {
      await deletePersonnel.mutateAsync(deleteTarget.id);
      toast({
        title: "Removed from the roster",
        description:
          count > 0
            ? `${deleteTarget.name} and ${count} leave request${count === 1 ? "" : "s"} were deleted.`
            : deleteTarget.name,
      });
      setDeleteTarget(null);
    } catch (error) {
      toast({
        title: "Could not remove this person",
        description: error instanceof Error ? error.message : "Please try again.",
        variant: "destructive",
      });
    }
  };

  const isLoading = personnelQuery.isLoading || requestsQuery.isLoading || rotationQuery.isLoading;
  const isFetching = personnelQuery.isFetching || requestsQuery.isFetching || rotationQuery.isFetching;
  const error = personnelQuery.error ?? requestsQuery.error ?? rotationQuery.error;
  const activeCount = personnel.filter((p) => p.active).length;

  return (
    <div className="grid gap-8">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-teal-700 uppercase dark:text-teal-300">
            Roster
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Personnel</h1>
          <p className="mt-2 max-w-2xl text-muted-foreground">
            {personnel.length === 0
              ? "The people whose duty days can have leave requested. Only admins can edit this list."
              : `${activeCount} active ${activeCount === 1 ? "person" : "people"} · ${personnel.length} on record. Only admins can edit names, roles or roster status.`}
          </p>
        </div>
        {ready && isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="lg" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload aria-hidden />
              Import CSV
            </Button>
            <Button size="lg" onClick={() => setFormTarget({ mode: "new" })}>
              <UserRoundPlus aria-hidden />
              Add personnel
            </Button>
          </div>
        )}
      </header>

      {error && (
        <DbErrorAlert
          title="Could not load the roster"
          message={error instanceof Error ? error.message : null}
        />
      )}

      <SlowConnectionNote active={isLoading || isFetching} />

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <Card key={i} className="gap-4 py-5">
              <CardContent className="grid gap-4 px-5">
                <div className="flex items-center gap-3">
                  <Skeleton className="size-12 rounded-2xl" />
                  <div className="grid gap-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
                <Skeleton className="h-14 w-full rounded-lg" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : sorted.length === 0 ? (
        <Card className="border-dashed shadow-none">
          <CardContent className="grid justify-items-center gap-3 px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
              <Users className="size-6" aria-hidden />
            </span>
            <p className="font-medium">The roster is empty</p>
            <p className="max-w-sm text-sm text-muted-foreground">
              {ready && isAdmin
                ? "Add the people who take duty shifts. Once they're on the roster, leave can be requested for them."
                : "An admin needs to add people to the roster before leave requests can be made."}
            </p>
            {ready && isAdmin && (
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button onClick={() => setFormTarget({ mode: "new" })}>
                  <UserRoundPlus aria-hidden />
                  Add the first person
                </Button>
                <Button variant="outline" onClick={() => setImportOpen(true)}>
                  <Upload aria-hidden />
                  Import CSV
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sorted.map((person) => {
            const stats = statsById.get(person.id) ?? { approvedDaysAhead: 0, pending: 0, requests: 0 };
            return (
              <article
                key={person.id}
                className={cn(
                  "flex flex-col gap-4 rounded-xl border bg-card p-5 shadow-xs",
                  !person.active && "border-dashed bg-muted/30",
                )}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={cn(
                      "grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-teal-100 to-sky-100 text-base font-semibold text-teal-900 dark:from-teal-400/20 dark:to-sky-400/10 dark:text-teal-100",
                      !person.active && "from-muted to-muted text-muted-foreground dark:from-muted dark:to-muted",
                    )}
                    aria-hidden
                  >
                    {getInitials(person.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="leading-snug font-semibold break-words">{person.name}</p>
                      <span
                        className={cn(
                          "mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap",
                          person.active
                            ? "bg-teal-100 text-teal-900 dark:bg-teal-400/15 dark:text-teal-100"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {person.active ? "Active" : "Inactive"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">{person.role ?? "No role set"}</p>
                  </div>
                </div>

                <dl className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-lg bg-muted/60 px-2 py-2">
                    <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Leave ahead
                    </dt>
                    <dd className="text-lg leading-tight font-semibold tabular-nums">
                      {stats.approvedDaysAhead}
                      <span className="text-xs font-normal text-muted-foreground">
                        {" "}
                        day{stats.approvedDaysAhead === 1 ? "" : "s"}
                      </span>
                    </dd>
                  </div>
                  <div
                    className={cn(
                      "rounded-lg px-2 py-2",
                      stats.pending > 0
                        ? "bg-amber-50 dark:bg-amber-400/10"
                        : "bg-muted/60",
                    )}
                  >
                    <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Pending
                    </dt>
                    <dd className="text-lg leading-tight font-semibold tabular-nums">{stats.pending}</dd>
                  </div>
                  <div className="rounded-lg bg-muted/60 px-2 py-2">
                    <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                      Requests
                    </dt>
                    <dd className="text-lg leading-tight font-semibold tabular-nums">{stats.requests}</dd>
                  </div>
                </dl>

                {ready && isAdmin && (
                  <div className="mt-auto flex items-center justify-between gap-2 border-t pt-3">
                    <label className="flex cursor-pointer items-center gap-2 text-sm">
                      <Switch
                        checked={person.active}
                        disabled={updatePersonnel.isPending}
                        aria-label={`Roster status for ${person.name}`}
                        onCheckedChange={(checked) => void handleToggleActive(person, checked)}
                      />
                      <span className="text-muted-foreground">Active</span>
                    </label>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setFormTarget({ mode: "edit", person })}
                      >
                        <Pencil aria-hidden />
                        Edit
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={`Delete ${person.name}`}
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                        onClick={() => setDeleteTarget(person)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {formTarget && (
        <PersonnelFormDialog
          key={formTarget.mode === "edit" ? formTarget.person.id : "new"}
          person={formTarget.mode === "edit" ? formTarget.person : null}
          onClose={() => setFormTarget(null)}
        />
      )}

      {importOpen && <PersonnelImportDialog onClose={() => setImportOpen(false)} />}

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {deleteTarget ? `Remove ${deleteTarget.name} from the roster?` : "Remove from the roster?"}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && requestCountFor(deleteTarget.id) > 0
                ? `This also permanently deletes ${requestCountFor(deleteTarget.id)} leave request${requestCountFor(deleteTarget.id) === 1 ? "" : "s"} for ${deleteTarget.name}. If they are just away for a while, set them to inactive instead.`
                : "They have no leave requests. This can't be undone. If they are just away for a while, set them to inactive instead."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletePersonnel.isPending}>Keep them</AlertDialogCancel>
            <AlertDialogAction
              onClick={(event) => {
                event.preventDefault();
                void handleDelete();
              }}
              disabled={deletePersonnel.isPending}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deletePersonnel.isPending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <UserRoundX aria-hidden />
              )}
              Remove person
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default PersonnelPage;
