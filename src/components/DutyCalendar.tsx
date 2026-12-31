import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatDateLong, formatMonthTitle, monthGrid, todayString } from "@/lib/dates";
import { dutyStrengthOn, MIN_DUTY_PERSONNEL, type DutyStrength } from "@/lib/dutyStrength";
import { makeSlotLimit } from "@/lib/leaveSlots";
import { isDutyDate, type RotationSettings } from "@/lib/rotation";
import { getPublicHoliday } from "@/lib/sgHolidays";
import type { LeaveRequest, LeaveSlotOverride, Personnel } from "@/lib/types";
import { cn } from "@/lib/utils";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

interface DayInfo {
  duty: boolean;
  approved: string[];
  pending: string[];
}

interface DutyCalendarProps {
  rotation: RotationSettings;
  requests: LeaveRequest[];
  personnel: Personnel[];
  /** Date-range leave-slot changes set by an admin. */
  overrides: LeaveSlotOverride[];
  selectedDate: string;
  onSelectDate: (date: string) => void;
}

/** Month calendar that shades duty days and flags days with leave activity. */
export function DutyCalendar({
  rotation,
  requests,
  personnel,
  overrides,
  selectedDate,
  onSelectDate,
}: DutyCalendarProps) {
  const today = todayString();

  // Open on the month of the next duty day so a brand-new rotation isn't hidden
  // behind an empty "current month".
  const initialMonth = useMemo(() => {
    const focus = today < rotation.anchor_date ? rotation.anchor_date : today;
    return { year: Number(focus.slice(0, 4)), month: Number(focus.slice(5, 7)) - 1 };
  }, [today, rotation.anchor_date]);

  const [view, setView] = useState(initialMonth);

  const grid = useMemo(() => monthGrid(view.year, view.month), [view]);

  const nameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const person of personnel) map.set(person.id, person.name);
    return map;
  }, [personnel]);

  const dayInfo = useMemo(() => {
    const info = new Map<string, DayInfo>();
    for (const date of grid) {
      const duty = isDutyDate(date, rotation);
      if (!duty) continue;
      const approved: string[] = [];
      const pending: string[] = [];
      for (const request of requests) {
        if (date < request.start_date || date > request.end_date) continue;
        const name = nameById.get(request.personnel_id) ?? "Unknown";
        if (request.status === "approved") approved.push(name);
        else if (request.status === "pending") pending.push(name);
      }
      info.set(date, { duty, approved, pending });
    }
    return info;
  }, [grid, rotation, requests, nameById]);

  // Leave-slot limit per date (rotation default, unless an admin set a date-range change).
  const slotLimit = useMemo(() => makeSlotLimit(rotation, overrides), [rotation, overrides]);

  // Duty strength per duty date: non-WRO personnel available vs the minimum of 24.
  const strengthByDate = useMemo(() => {
    const map = new Map<string, DutyStrength>();
    for (const date of grid) {
      if (isDutyDate(date, rotation)) map.set(date, dutyStrengthOn(date, personnel, requests));
    }
    return map;
  }, [grid, rotation, personnel, requests]);

  const shiftMonth = (delta: number) => {
    setView((current) => {
      const next = new Date(Date.UTC(current.year, current.month + delta, 1));
      return { year: next.getUTCFullYear(), month: next.getUTCMonth() };
    });
  };

  const monthPrefix = `${view.year}-${String(view.month + 1).padStart(2, "0")}`;
  const isCurrentMonth = today.startsWith(monthPrefix);

  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-semibold tracking-tight" aria-live="polite">
          {formatMonthTitle(view.year, view.month)}
        </h2>
        <div className="flex items-center gap-1">
          {!isCurrentMonth && (
            <Button
              variant="ghost"
              size="sm"
              className="mr-1 text-xs"
              onClick={() => {
                const focus = today < rotation.anchor_date ? rotation.anchor_date : today;
                setView({ year: Number(focus.slice(0, 4)), month: Number(focus.slice(5, 7)) - 1 });
              }}
            >
              {today < rotation.anchor_date ? "Rotation start" : "Today"}
            </Button>
          )}
          <Button variant="outline" size="icon-sm" aria-label="Previous month" onClick={() => shiftMonth(-1)}>
            <ChevronLeft />
          </Button>
          <Button variant="outline" size="icon-sm" aria-label="Next month" onClick={() => shiftMonth(1)}>
            <ChevronRight />
          </Button>
        </div>
      </div>

      <div className="mt-4 grid grid-cols-7 gap-1 text-center text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        {WEEKDAYS.map((day) => (
          <div key={day} className="pb-1">
            {day.slice(0, 3)}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {grid.map((date) => {
          const inMonth = date.startsWith(monthPrefix);
          const duty = isDutyDate(date, rotation);
          const info = dayInfo.get(date);
          const isToday = date === today;
          const isSelected = date === selectedDate;
          const isPast = date < today;
          const dayNumber = Number(date.slice(8, 10));
          const approvedCount = info?.approved.length ?? 0;
          const pendingCount = info?.pending.length ?? 0;
          const holiday = getPublicHoliday(date);
          const limit = slotLimit(date);
          const strength = strengthByDate.get(date);
          const belowMinimum = strength?.belowMinimum ?? false;
          const takenCount = approvedCount + pendingCount;
          const slotsFull = duty && takenCount >= limit;

          const labelParts = [formatDateLong(date)];
          if (isToday) labelParts.push("today");
          labelParts.push(duty ? "duty day" : "off duty");
          if (holiday) labelParts.push(`Singapore public holiday: ${holiday.name}`);
          if (duty && strength) {
            labelParts.push(
              `duty strength: ${strength.available} of ${MIN_DUTY_PERSONNEL} minimum` +
                (belowMinimum ? ` (short by ${Math.abs(strength.balance)})` : ""),
            );
          }
          if (duty) {
            labelParts.push(
              `leave slots: ${takenCount} of ${limit} used${slotsFull ? " (full)" : ""}`,
            );
          }
          if (duty && approvedCount > 0) {
            labelParts.push(`${approvedCount} on approved leave`);
          }
          if (duty && pendingCount > 0) {
            labelParts.push(`${pendingCount} pending leave request${pendingCount === 1 ? "" : "s"}`);
          }

          return (
            <button
              key={date}
              type="button"
              onClick={() => onSelectDate(date)}
              aria-label={labelParts.join(", ")}
              aria-pressed={isSelected}
              className={cn(
                "relative flex h-16 flex-col items-stretch rounded-lg border p-1 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/70 sm:h-[4.75rem] sm:p-1.5",
                inMonth ? "border-border/70" : "border-transparent",
                duty
                  ? "border-teal-600/25 bg-gradient-to-br from-teal-50 to-sky-50 hover:from-teal-100 hover:to-sky-100 dark:border-teal-300/20 dark:from-teal-400/15 dark:to-sky-400/10 dark:hover:from-teal-400/25 dark:hover:to-sky-400/15"
                  : holiday
                    ? "bg-rose-50 hover:bg-rose-100 dark:bg-rose-400/10 dark:hover:bg-rose-400/15"
                    : "bg-muted/30 hover:bg-muted/60",
                holiday && "border-rose-400/80",
                isPast && !duty && "opacity-60",
                isSelected && "ring-2 ring-primary ring-offset-2 ring-offset-background",
              )}
            >
              <span
                className={cn(
                  "grid size-6 place-items-center rounded-full text-[13px] font-semibold tabular-nums",
                  inMonth ? "text-foreground" : "text-muted-foreground/60",
                  duty && inMonth && "text-teal-900 dark:text-teal-100",
                  isToday && "bg-primary text-primary-foreground",
                )}
              >
                {dayNumber}
              </span>

              {holiday && (
                <>
                  <span
                    className={cn(
                      "absolute top-1.5 right-1.5 size-2 rounded-full bg-rose-500 sm:hidden",
                      !inMonth && "opacity-50",
                    )}
                    aria-hidden
                  />
                  <span
                    className={cn(
                      "absolute top-1 right-1 hidden rounded-sm bg-rose-500 px-1 text-[8px] leading-[13px] font-bold tracking-wide text-white sm:inline",
                      !inMonth && "opacity-50",
                    )}
                    aria-hidden
                  >
                    PH
                  </span>
                </>
              )}

              {duty && inMonth && (
                <span className="mt-auto flex items-center gap-1">
                  <span
                    title={
                      belowMinimum && strength
                        ? `Below the ${MIN_DUTY_PERSONNEL}-person minimum (${strength.available} available)`
                        : `Duty day (minimum ${MIN_DUTY_PERSONNEL} personnel)`
                    }
                    className={cn(
                      "hidden rounded-sm px-1 py-px text-[9px] leading-tight font-bold tracking-wider text-white uppercase sm:inline",
                      belowMinimum
                        ? "bg-rose-500"
                        : "bg-teal-600/90 dark:bg-teal-400/90 dark:text-teal-950",
                    )}
                  >
                    On
                  </span>
                  <span
                    title={`${takenCount} of ${limit} leave slots used`}
                    className={cn(
                      "rounded-sm px-1 py-px text-[10px] leading-tight font-bold tabular-nums",
                      slotsFull
                        ? "bg-rose-500 text-white"
                        : "bg-white/80 text-teal-900 dark:bg-teal-950/40 dark:text-teal-100",
                    )}
                  >
                    {takenCount}/{limit}
                  </span>
                  {pendingCount > 0 && (
                    <span
                      className="ml-auto size-2 rounded-full bg-amber-500"
                      aria-hidden
                    />
                  )}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3.5 rounded-sm border border-teal-600/30 bg-gradient-to-br from-teal-100 to-sky-100 dark:from-teal-400/25 dark:to-sky-400/15" />
          Duty day (24 h on)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="rounded-sm bg-rose-500 px-1 text-[9px] leading-tight font-bold tracking-wider text-white uppercase">
            On
          </span>
          Below the {MIN_DUTY_PERSONNEL}-person minimum (WRO not counted)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="rounded-sm bg-rose-500 px-1 text-[10px] leading-tight font-bold text-white">PH</span>
          Singapore public holiday (MOM)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-3.5 rounded-sm bg-muted/70" />
          Off duty (48 h)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-2 rounded-full bg-amber-500" />
          Pending request
        </span>
        <span className="flex items-center gap-1.5">
          <span className="rounded-sm bg-teal-600/90 px-1 text-[10px] font-bold text-white tabular-nums dark:bg-teal-400/90 dark:text-teal-950">
            1/2
          </span>
          Leave slots used on a duty day
        </span>
        <span className="flex items-center gap-1.5">
          <span className="rounded-sm bg-rose-500 px-1 text-[10px] font-bold text-white tabular-nums">2/2</span>
          All leave slots taken
        </span>
      </div>
    </div>
  );
}

export default DutyCalendar;
