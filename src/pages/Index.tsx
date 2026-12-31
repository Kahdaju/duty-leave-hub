import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSeoMeta } from "@unhead/react";
import {
  ArrowRight,
  CalendarCheck2,
  CalendarClock,
  CalendarPlus,
  Clock3,
  RadioTower,
  ShieldCheck,
  UserRoundCheck,
  Users,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { DbErrorAlert } from "@/components/DbErrorAlert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { DutyCalendar } from "@/components/DutyCalendar";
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
  formatDateShort,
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

function StatCard({
  icon: Icon,
  label,
  value,
  hint,
  tone = "default",
}: {
  icon: typeof Users;
  label: string;
  value: string;
  hint: string;
  tone?: "default" | "good" | "warn";
}) {
  return (
    <Card className="gap-4 py-5">
      <CardContent className="flex items-start gap-3 px-5">
        <span
          className={cn(
            "grid size-10 shrink-0 place-items-center rounded-xl",
            tone === "good" && "bg-teal-100 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200",
            tone === "warn" && "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-200",
            tone === "default" && "bg-secondary text-secondary-foreground",
          )}
          aria-hidden
        >
          <Icon className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">{label}</p>
          <p className="mt-0.5 text-2xl leading-tight font-semibold tracking-tight">{value}</p>
          <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>
        </div>
      </CardContent>
    </Card>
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
  const upcomingDuty = useMemo(() => nextDutyDates(today, 6, rotation), [today, rotation]);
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
            <p className="mt-3 max-w-xl text-slate-300 sm:text-lg">
              Every third day is a 24-hour duty day, starting {formatDateLong(rotation.anchor_date)}. Check the
              schedule, see who is on leave, and file a request in under a minute.
            </p>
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

            {upcomingDuty.length > 1 && (
              <div className="mt-5 border-t border-white/10 pt-4">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                  Coming up
                </p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {upcomingDuty.slice(1).map((date) => (
                    <li
                      key={date}
                      className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-xs font-medium text-slate-200 tabular-nums"
                    >
                      {formatDateShort(date)}
                    </li>
                  ))}
                </ul>
              </div>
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

      {/* Stats ----------------------------------------------------------- */}
      <section aria-label="At a glance" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon={onDutyToday ? CalendarCheck2 : CalendarClock}
          tone={onDutyToday ? "good" : "default"}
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
        <StatCard
          icon={Clock3}
          tone={pendingCount > 0 ? "warn" : "default"}
          label="Pending requests"
          value={String(pendingCount)}
          hint={pendingCount === 1 ? "Waiting for admin review" : "Waiting for admin review"}
        />
        <StatCard
          icon={ShieldCheck}
          label="Approved leave ahead"
          value={String(upcomingApproved)}
          hint={`${approvedDutyDaysAhead} duty day${approvedDutyDaysAhead === 1 ? "" : "s"} covered`}
        />
        <StatCard
          icon={Users}
          label="Roster"
          value={String(activeCount)}
          hint={`${personnel.length} ${personnel.length === 1 ? "person" : "people"} on record`}
        />
      </section>

      {/* Calendar + side panels ------------------------------------------ */}
      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr] lg:items-start">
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

        <div className="grid gap-6">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="grid gap-1.5">
                  <CardTitle className="text-lg">{formatDateLong(selectedDate)}</CardTitle>
                  <CardDescription>
                    {selectedIsDuty
                      ? `Duty day · ${rotation.on_days * 24} h on, then ${rotation.off_days * 24} h off`
                      : selectedBeforeStart
                        ? `Off duty · rotation starts ${formatDateLong(rotation.anchor_date)}`
                        : "Off duty day · no shift scheduled"}
                  </CardDescription>
                  {selectedHoliday && (
                    <p className="text-sm font-medium text-rose-700 dark:text-rose-300">
                      Public holiday · {selectedHoliday.name}
                      {selectedHoliday.note && (
                        <span className="block max-w-xs text-xs font-normal text-muted-foreground">
                          {selectedHoliday.note}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="grid gap-4">
              {selectedIsDuty && (
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border bg-muted/40 px-3 py-2.5 text-sm">
                  <span className="font-medium">Leave slots</span>
                  <span className="flex items-center gap-2">
                    {selectedLimit > 0 && selectedLimit <= 12 && (
                      <span className="flex items-center gap-1" aria-hidden>
                        {Array.from({ length: selectedLimit }, (_, index) => (
                          <span
                            key={index}
                            className={cn(
                              "size-2.5 rounded-full",
                              index < selectedTaken ? "bg-rose-500" : "bg-muted-foreground/25",
                            )}
                          />
                        ))}
                      </span>
                    )}
                    <span
                      className={cn(
                        "font-semibold tabular-nums",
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
                      <span className="text-xs text-muted-foreground">
                        {selectedLimit - selectedTaken} left
                      </span>
                    )}
                  </span>
                </div>
              )}

              {selectedIsDuty && (
                <div className="grid gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border bg-muted/40 px-3 py-2.5 text-sm">
                    <span className="font-medium">Duty strength</span>
                    <span className="flex items-center gap-2">
                      <span
                        className={cn(
                          "font-semibold tabular-nums",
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
                    </span>
                  </div>
                  <p className="px-1 text-xs text-muted-foreground">
                    {selectedStrength.counted} active personnel counted · {selectedStrength.onLeave} on approved
                    leave · {selectedStrength.wro} WRO not counted
                    {selectedStrength.pending > 0
                      ? ` · ${selectedStrength.pending} pending request${selectedStrength.pending === 1 ? "" : "s"} would take this to ${selectedStrength.available - selectedStrength.pending}`
                      : ""}
                  </p>
                </div>
              )}

              {!selectedIsDuty ? (
                <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                  {selectedBeforeStart
                    ? "Nothing is scheduled before the rotation begins. The first duty day is 2 January 2027."
                    : "No duty shift on this day. Pick a shaded duty day to see the leave list or request leave."}
                </p>
              ) : (
                <>
                  {selectedApproved.length === 0 && selectedPending.length === 0 && (
                    <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                      No leave booked. Everyone on the roster is available for this duty day.
                    </p>
                  )}

                  {selectedApproved.length > 0 && (
                    <div className="grid gap-2">
                      <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                        On approved leave
                      </p>
                      <ul className="grid gap-2">
                        {selectedApproved.map((request) => (
                          <li
                            key={request.id}
                            className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2.5 dark:border-emerald-400/20 dark:bg-emerald-400/10"
                          >
                            <div className="min-w-0">
                              <p className="flex flex-wrap items-center gap-1.5 font-medium">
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
                              {request.reason && (
                                <p className="text-sm text-muted-foreground">{request.reason}</p>
                              )}
                              {request.going_overseas && (
                                <p className="mt-0.5 text-sm text-rose-800 dark:text-rose-200">
                                  Going overseas
                                  {request.ptls_start_date && request.ptls_end_date
                                    ? ` · PTLS ${formatDateDMY(request.ptls_start_date)} – ${formatDateDMY(request.ptls_end_date)}`
                                    : ""}
                                </p>
                              )}
                              {request.admin_note && (
                                <p className="mt-0.5 text-sm text-emerald-800 dark:text-emerald-200">
                                  Admin: {request.admin_note}
                                </p>
                              )}
                            </div>
                            <RequestStatusBadge status="approved" />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedPending.length > 0 && (
                    <div className="grid gap-2">
                      <p className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase">
                        Pending requests
                      </p>
                      <ul className="grid gap-2">
                        {selectedPending.map((request) => (
                          <li
                            key={request.id}
                            className="flex items-start justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/60 px-3 py-2.5 dark:border-amber-400/20 dark:bg-amber-400/10"
                          >
                            <div className="min-w-0">
                              <p className="flex flex-wrap items-center gap-1.5 font-medium">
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
                              {request.reason && (
                                <p className="text-sm text-muted-foreground">{request.reason}</p>
                              )}
                              {request.going_overseas && (
                                <p className="mt-0.5 text-sm text-rose-800 dark:text-rose-200">
                                  Going overseas
                                  {request.ptls_start_date && request.ptls_end_date
                                    ? ` · PTLS ${formatDateDMY(request.ptls_start_date)} – ${formatDateDMY(request.ptls_end_date)}`
                                    : ""}
                                </p>
                              )}
                            </div>
                            <RequestStatusBadge status="pending" />
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {selectedIsPast ? (
                    <p className="text-sm text-muted-foreground">This duty day has already passed.</p>
                  ) : (
                    <LeaveRequestButton defaultDate={selectedDate} className="w-full sm:w-auto">
                      Request leave for this day
                    </LeaveRequestButton>
                  )}
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Upcoming duty days</CardTitle>
              <CardDescription>Next six duty days from today.</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-1.5">
              {isLoading ? (
                Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-12 rounded-xl" />)
              ) : (
                upcomingDuty.map((date) => {
                  const dayRequests = requestsOn(date);
                  const approved = dayRequests.filter((r) => r.status === "approved").length;
                  const pending = dayRequests.filter((r) => r.status === "pending").length;
                  const isSelected = date === selectedDate;
                  const holiday = getPublicHoliday(date);
                  const limit = slotLimit(date);
                  const taken = approved + pending;
                  const slotsFull = taken >= limit;
                  const strength = dutyStrengthOn(date, personnel, requests);
                  return (
                    <button
                      key={date}
                      type="button"
                      onClick={() => setSelectedDate(date)}
                      aria-pressed={isSelected}
                      className={cn(
                        "flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/70",
                        isSelected
                          ? "border-teal-600/40 bg-teal-50 dark:border-teal-300/30 dark:bg-teal-400/10"
                          : "border-border/70 hover:bg-muted/60",
                      )}
                    >
                      <span className="flex items-center gap-3">
                        <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-teal-50 to-sky-50 text-center text-sm font-semibold text-teal-900 tabular-nums dark:from-teal-400/15 dark:to-sky-400/10 dark:text-teal-100">
                          {dayOfMonth(date)}
                        </span>
                        <span className="grid">
                          <span className="flex items-center gap-2 font-medium">
                            {formatDateMedium(date)}
                            {holiday && (
                              <span className="rounded-sm bg-rose-500 px-1 py-px text-[9px] leading-tight font-bold tracking-wide text-white">
                                PH
                              </span>
                            )}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {holiday
                              ? `Public holiday · ${holiday.name}`
                              : date === today
                                ? "Today · 24 h shift"
                                : "24 h shift · 00:00–24:00"}
                          </span>
                        </span>
                      </span>
                      <span className="flex flex-wrap shrink-0 items-center justify-end gap-1.5 text-xs">
                        <span
                          title={`${taken} of ${limit} leave slots used`}
                          className={cn(
                            "rounded-full px-2 py-0.5 font-semibold tabular-nums",
                            slotsFull
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-400/20 dark:text-rose-200"
                              : "bg-teal-100 text-teal-900 dark:bg-teal-400/15 dark:text-teal-100",
                          )}
                        >
                          {taken}/{limit} slots
                        </span>
                        <span
                          title={`Duty strength: ${strength.available} available, minimum ${MIN_DUTY_PERSONNEL} (WRO not counted)`}
                          className={cn(
                            "rounded-full px-2 py-0.5 font-semibold tabular-nums",
                            strength.belowMinimum
                              ? "bg-rose-100 text-rose-800 dark:bg-rose-400/20 dark:text-rose-200"
                              : "bg-muted text-muted-foreground",
                          )}
                        >
                          {strength.available}/{MIN_DUTY_PERSONNEL}
                        </span>
                      </span>
                    </button>
                  );
                })
              )}
              {!isLoading && upcomingDuty.length === 0 && (
                <p className="rounded-xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                  No upcoming duty days found. Check the rotation settings on the Admin page.
                </p>
              )}
            </CardContent>
          </Card>

          <Card className="border-dashed bg-transparent shadow-none">
            <CardContent className="grid gap-3 px-5 text-sm">
              <p className="flex items-center gap-2 font-semibold">
                <UserRoundCheck className="size-4 text-teal-700 dark:text-teal-300" aria-hidden />
                How the rotation works
              </p>
              <div className="grid grid-cols-2 gap-2 text-center sm:grid-cols-4">
                {[
                  { label: "On duty", value: `${rotation.on_days * 24} h`, tone: "bg-teal-100 text-teal-900 dark:bg-teal-400/15 dark:text-teal-100" },
                  { label: "Off duty", value: `${rotation.off_days * 24} h`, tone: "bg-muted text-foreground" },
                  { label: "Cycle", value: `${(rotation.on_days + rotation.off_days) * 24} h`, tone: "bg-secondary text-secondary-foreground" },
                  { label: "Leave slots", value: String(rotation.max_leave_slots), tone: "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-100" },
                ].map((item) => (
                  <div key={item.label} className={cn("rounded-xl px-2 py-3", item.tone)}>
                    <p className="text-lg font-semibold tabular-nums">{item.value}</p>
                    <p className="text-[11px] font-semibold tracking-wider uppercase opacity-70">{item.label}</p>
                  </div>
                ))}
              </div>
              <p className="text-muted-foreground">
                Anchor day: {formatDateLong(rotation.anchor_date)}. Duty days repeat every{" "}
                {rotation.on_days + rotation.off_days} days. Leave requests cover whichever duty days fall inside
                the requested dates.
              </p>
              <p className="text-muted-foreground">
                Leave slots: up to <span className="font-medium text-foreground">{rotation.max_leave_slots}</span>{" "}
                {rotation.max_leave_slots === 1 ? "person" : "people"} can be on leave on each duty day. Requests
                that would exceed this are auto-rejected. An admin can raise or lower the slots for specific
                dates in Schedule settings.
              </p>
              <p className="text-muted-foreground">
                Minimum duty strength: <span className="font-medium text-foreground">{MIN_DUTY_PERSONNEL}</span>{" "}
                personnel per duty day. Staff whose role is{" "}
                <span className="font-medium text-foreground">WRO</span> are not counted towards the minimum — they
                still take leave and are listed in the leave information when they are away.
              </p>
              {canSeeRequests && (
                <Button asChild variant="outline" size="sm" className="w-fit">
                  <Link to="/requests">
                    <CalendarPlus aria-hidden />
                    Go to requests
                  </Link>
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default Index;
