import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSeoMeta } from "@unhead/react";
import { ArrowRight, RadioTower } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DbErrorAlert } from "@/components/DbErrorAlert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DutyCalendar } from "@/components/DutyCalendar";
import { LeaveLookup } from "@/components/LeaveLookup";
import { LeaveRequestButton } from "@/components/LeaveRequestDialog";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { SlowConnectionNote } from "@/components/SlowConnectionNote";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useLeaveRequests, useLeaveSlotOverrides, usePersonnel, useRotation } from "@/hooks/useDutyData";
import { dutyStrengthOn, isWro, MIN_DUTY_PERSONNEL } from "@/lib/dutyStrength";
import { makeSlotLimit } from "@/lib/leaveSlots";
import {
  dayOfMonth,
  diffDays,
  formatDateDMY,
  formatDateLong,
  formatDateMedium,
  formatMonthShort,
  formatWeekday,
  todayString,
} from "@/lib/dates";
import { getPublicHoliday } from "@/lib/sgHolidays";
import {
  DEFAULT_ROTATION,
  describeRotation,
  dutyDatesInRange,
  isDutyDate,
  nextDutyDates,
} from "@/lib/rotation";
import type { LeaveRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

function countdownLabel(date: string, today: string): string {
  const days = diffDays(today, date);
  if (days === 0) return "Today — the duty day is live";
  if (days === 1) return "Tomorrow";
  return `In ${days} days`;
}

/** One row of the at-a-glance summary strip. */
function SummaryItem({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="bg-card px-4 py-3">
      <dt className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-0.5 text-sm font-medium">
        {value}
        <span className="block text-xs font-normal text-muted-foreground">{hint}</span>
      </dd>
    </div>
  );
}

const Index = () => {
  useSeoMeta({
    title: "Duty Leave Hub — 24/48 duty rotation & leave requests",
    description:
      "See the 24-hour duty schedule, check who is on leave, and request or approve duty leave. Rotation anchored to 2 January 2027.",
  });

  const today = todayString();
  const { ready: adminReady, isAdmin } = useAdminAuth();
  // Links to the admin-only pages are only shown to signed-in admins.
  const canSeeRequests = adminReady && isAdmin;

  const personnelQuery = usePersonnel();
  const requestsQuery = useLeaveRequests();
  const rotationQuery = useRotation();
  const overridesQuery = useLeaveSlotOverrides();

  const personnel = personnelQuery.data ?? [];
  const requests = requestsQuery.data ?? [];
  const rotation = rotationQuery.data ?? DEFAULT_ROTATION;
  const slotOverrides = overridesQuery.data ?? [];

  // Effective leave-slot limit per date (rotation default, or an admin's date-range change).
  const slotLimit = useMemo(() => makeSlotLimit(rotation, slotOverrides), [rotation, slotOverrides]);

  // Personnel whose role is WRO (not counted towards the 24-person minimum, but shown in leave info).
  const wroById = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const person of personnel) map.set(person.id, isWro(person));
    return map;
  }, [personnel]);

  const nextDuty = useMemo(() => nextDutyDates(today, 1, rotation)[0], [today, rotation]);
  const onDutyToday = isDutyDate(today, rotation);

  const [selectedDate, setSelectedDate] = useState<string>(() => nextDutyDates(today, 1, DEFAULT_ROTATION)[0] ?? today);

  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const person of personnel) map.set(person.id, person.name);
    return map;
  }, [personnel]);

  const requestsOn = (date: string): LeaveRequest[] =>
    requests.filter((request) => request.start_date <= date && request.end_date >= date);

  const selectedRequests = requestsOn(selectedDate);
  const selectedApproved = selectedRequests.filter((r) => r.status === "approved");
  const selectedPending = selectedRequests.filter((r) => r.status === "pending");
  const selectedIsDuty = isDutyDate(selectedDate, rotation);
  const selectedHoliday = getPublicHoliday(selectedDate);

  // Leave slots: the limit that applies on the selected date, and how many slots it has taken.
  const selectedLimit = slotLimit(selectedDate);
  const selectedTaken = selectedApproved.length + selectedPending.length;
  const selectedSlotsFull = selectedTaken >= selectedLimit;
  const selectedStrength = dutyStrengthOn(selectedDate, personnel, requests);
  const selectedBeforeStart = selectedDate < rotation.anchor_date;
  const selectedIsPast = selectedDate < today;

  const activeCount = personnel.filter((p) => p.active).length;
  const pendingCount = requests.filter((r) => r.status === "pending").length;
  const upcomingApproved = requests.filter((r) => r.status === "approved" && r.end_date >= today).length;

  const approvedDutyDaysAhead = useMemo(() => {
    const dates = new Set<string>();
    for (const request of requests) {
      if (request.status !== "approved" || request.end_date < today) continue;
      const start = request.start_date < today ? today : request.start_date;
      for (const date of dutyDatesInRange(start, request.end_date, rotation)) dates.add(date);
    }
    return dates.size;
  }, [requests, today, rotation]);

  const isLoading =
    personnelQuery.isLoading || requestsQuery.isLoading || rotationQuery.isLoading || overridesQuery.isLoading;
  const isFetching = personnelQuery.isFetching || requestsQuery.isFetching || rotationQuery.isFetching;
  const error = personnelQuery.error ?? requestsQuery.error ?? rotationQuery.error;

  // One compact row per leave request, used in the list under the calendar.
  const renderLeaveRow = (request: LeaveRequest) => {
    const isApproved = request.status === "approved";
    return (
      <li key={request.id} className="flex items-start justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex min-w-0 items-start gap-2.5">
          <span
            className={cn("mt-1.5 size-2 shrink-0 rounded-full", isApproved ? "bg-emerald-500" : "bg-amber-500")}
            aria-hidden
          />
          <div className="min-w-0">
            <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium">
              {nameById.get(request.personnel_id) ?? "Unknown"}
              {wroById.get(request.personnel_id) && (
                <span
                  title="WRO — not counted towards the 24-person minimum"
                  className="rounded-full bg-sky-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-sky-900 uppercase dark:bg-sky-400/15 dark:text-sky-100"
                >
                  WRO
                </span>
              )}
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
        </div>
        <RequestStatusBadge status={request.status} />
      </li>
    );
  };

  return (
    <div className="grid gap-8">
      {/* Hero ------------------------------------------------------------ */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900 text-white shadow-sm">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_12%_15%,rgba(20,184,166,0.38),transparent_55%),radial-gradient(circle_at_88%_0%,rgba(56,189,248,0.28),transparent_50%)]"
        />
        <div
          aria-hidden
          className="surface-grid pointer-events-none absolute inset-0 text-white opacity-[0.07]"
        />
        <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[1.35fr_1fr] lg:items-center lg:p-10">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-semibold tracking-[0.18em] text-teal-200 uppercase">
              <RadioTower className="size-3.5" aria-hidden />
              {describeRotation(rotation)}
            </p>
            <h1 className="mt-4 text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
              Duty leave, without the group chat.
            </h1>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <LeaveRequestButton
                size="lg"
                className="bg-white text-slate-900 hover:bg-slate-100 focus-visible:ring-white/70"
              >
                Request leave
              </LeaveRequestButton>
              {canSeeRequests && (
                <Button
                  asChild
                  variant="ghost"
                  size="lg"
                  className="text-white hover:bg-white/10 hover:text-white focus-visible:ring-white/70"
                >
                  <Link to="/requests">
                    View requests
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-sm">
            <p className="text-[11px] font-semibold tracking-[0.18em] text-teal-200 uppercase">
              {onDutyToday ? "Duty is live today" : "Next duty day"}
            </p>
            {nextDuty ? (
              <div className="mt-4 flex items-center gap-4">
                <div className="grid size-20 shrink-0 place-items-center rounded-2xl border border-teal-300/25 bg-teal-400/15">
                  <div className="text-center leading-tight">
                    <p className="text-[10px] font-semibold tracking-[0.16em] text-teal-200 uppercase">
                      {formatMonthShort(nextDuty)}
                    </p>
                    <p className="text-3xl font-semibold text-white tabular-nums">{dayOfMonth(nextDuty)}</p>
                  </div>
                </div>
                <div className="min-w-0">
                  <p className="text-xl font-semibold tracking-tight">{formatWeekday(nextDuty)}</p>
                  <p className="text-sm text-slate-300">{countdownLabel(nextDuty, today)}</p>
                  <p className="mt-1 text-xs text-slate-400">{formatDateLong(nextDuty)} · 24 h shift</p>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-slate-300">The rotation has not been configured yet.</p>
            )}

          </div>
        </div>
      </section>

      {error && (
        <DbErrorAlert
          title="Could not load the schedule"
          message={error instanceof Error ? error.message : null}
        />
      )}

      <SlowConnectionNote active={isLoading || isFetching} />

      {/* At a glance — compact summary strip --------------------------- */}
      <section aria-label="At a glance">
        <dl className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
          <SummaryItem
            label="Today"
            value={onDutyToday ? "On duty" : "Off duty"}
            hint={
              onDutyToday
                ? "A 24-hour duty day is running"
                : nextDuty
                  ? `Next duty day ${formatDateMedium(nextDuty)}`
                  : "No duty day scheduled"
            }
          />
          <SummaryItem
            label="Pending requests"
            value={String(pendingCount)}
            hint="Waiting for admin review"
          />
          <SummaryItem
            label="Approved leave ahead"
            value={String(upcomingApproved)}
            hint={`${approvedDutyDaysAhead} duty day${approvedDutyDaysAhead === 1 ? "" : "s"} covered`}
          />
          <SummaryItem
            label="Roster"
            value={String(activeCount)}
            hint={`${personnel.length} ${personnel.length === 1 ? "person" : "people"} on record`}
          />
        </dl>
      </section>

      {/* Check your leave (everyone, no sign-in needed) --------------------- */}
      <LeaveLookup />

      {/* Duty calendar --------------------------------------------------- */}
      <Card>
        <CardHeader>
          <CardTitle>Duty calendar</CardTitle>
          <CardDescription>
            Shaded days are 24-hour duty days. Pick any day to see who is on leave.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="grid gap-3">
              <Skeleton className="h-6 w-40" />
              <div className="grid grid-cols-7 gap-1">
                {Array.from({ length: 42 }, (_, i) => (
                  <Skeleton key={i} className="h-16 rounded-lg sm:h-[4.75rem]" />
                ))}
              </div>
            </div>
          ) : (
            <DutyCalendar
              rotation={rotation}
              requests={requests}
              personnel={personnel}
              overrides={slotOverrides}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />
          )}
        </CardContent>
      </Card>

      {/* Selected day + leave list (below the calendar) ------------------- */}
      <section aria-label="Selected day" className="overflow-hidden rounded-xl border bg-card">
        <header className="flex flex-wrap items-start justify-between gap-3 px-4 py-4 sm:px-6">
          <div className="grid gap-0.5">
            <h2 className="text-lg font-semibold tracking-tight">{formatDateLong(selectedDate)}</h2>
            <p className="text-sm text-muted-foreground">
              {selectedIsDuty
                ? `Duty day · ${rotation.on_days * 24} h on, then ${rotation.off_days * 24} h off`
                : selectedBeforeStart
                  ? `Off duty · rotation starts ${formatDateLong(rotation.anchor_date)}`
                  : "Off duty day · no shift scheduled"}
            </p>
            {selectedHoliday && (
              <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
                Public holiday · {selectedHoliday.name}
                {selectedHoliday.note && (
                  <span className="block text-xs font-normal text-muted-foreground">
                    {selectedHoliday.note}
                  </span>
                )}
              </p>
            )}
          </div>
          {selectedIsDuty && !selectedIsPast && (
            <LeaveRequestButton defaultDate={selectedDate} size="sm" variant="outline">
              Request leave for this day
            </LeaveRequestButton>
          )}
        </header>

        {selectedIsDuty ? (
          <>
            <dl className="border-t text-sm">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-4 py-3 sm:px-6">
                <dt className="text-muted-foreground">Leave slots</dt>
                <dd className="flex items-center gap-2">
                  {selectedLimit > 0 && selectedLimit <= 12 && (
                    <span className="flex items-center gap-1" aria-hidden>
                      {Array.from({ length: selectedLimit }, (_, index) => (
                        <span
                          key={index}
                          className={cn(
                            "size-2 rounded-full",
                            index < selectedTaken ? "bg-rose-500" : "bg-muted-foreground/25",
                          )}
                        />
                      ))}
                    </span>
                  )}
                  <span
                    className={cn(
                      "font-medium tabular-nums",
                      selectedSlotsFull && "text-rose-700 dark:text-rose-300",
                    )}
                  >
                    {selectedTaken} of {selectedLimit} used
                  </span>
                  {selectedSlotsFull ? (
                    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:bg-rose-400/20 dark:text-rose-200">
                      Full
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">{selectedLimit - selectedTaken} left</span>
                  )}
                </dd>
              </div>

              <div className="border-t px-4 py-3 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                  <dt className="text-muted-foreground">Duty strength</dt>
                  <dd className="flex items-center gap-2">
                    <span
                      className={cn(
                        "font-medium tabular-nums",
                        selectedStrength.belowMinimum && "text-rose-700 dark:text-rose-300",
                      )}
                    >
                      {selectedStrength.available} of {MIN_DUTY_PERSONNEL} minimum
                    </span>
                    {selectedStrength.belowMinimum ? (
                      <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-800 dark:bg-rose-400/20 dark:text-rose-200">
                        Short by {Math.abs(selectedStrength.balance)}
                      </span>
                    ) : (
                      <span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-900 dark:bg-teal-400/15 dark:text-teal-100">
                        Met
                      </span>
                    )}
                  </dd>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selectedStrength.counted} active personnel counted · {selectedStrength.onLeave} on approved
                  leave · {selectedStrength.wro} WRO not counted
                  {selectedStrength.pending > 0
                    ? ` · ${selectedStrength.pending} pending request${selectedStrength.pending === 1 ? "" : "s"} would take this to ${selectedStrength.available - selectedStrength.pending}`
                    : ""}
                </p>
              </div>
            </dl>

            <div className="border-t">
              <h3 className="px-4 pt-4 text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase sm:px-6">
                Leave on this duty day
              </h3>
              {selectedApproved.length + selectedPending.length === 0 ? (
                <p className="px-4 py-5 text-sm text-muted-foreground sm:px-6">
                  No leave booked. Everyone on the roster is available for this duty day.
                </p>
              ) : (
                <ul className="mt-2 divide-y">
                  {[...selectedApproved, ...selectedPending].map(renderLeaveRow)}
                </ul>
              )}
            </div>
          </>
        ) : (
          <p className="border-t px-4 py-5 text-sm text-muted-foreground sm:px-6">
            {selectedBeforeStart
              ? "Nothing is scheduled before the rotation begins. The first duty day is 2 January 2027."
              : "No duty shift on this day. Pick a shaded duty day to see the leave list or request leave."}
          </p>
        )}
      </section>
    </div>
  );
};

export default Index;
