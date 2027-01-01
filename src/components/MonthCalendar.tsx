import { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMonthTitle, todayString } from "@/lib/dates";
import { getPublicHoliday } from "@/lib/sgHolidays";
import { cn } from "@/lib/utils";

const WEEKDAY_LABELS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/** Number of days in a month for the given UTC year/month (monthIndex is 0-based). */
function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

const pad = (n: number) => String(n).padStart(2, "0");

interface MonthCalendarProps {
  /** Selected date as `YYYY-MM-DD`, or "" when nothing is chosen yet. */
  value: string;
  onSelect: (date: string) => void;
  className?: string;
}

/**
 * The month grid behind the calendar button on every date field. It is a plain
 * DD/MM/YYYY-friendly picker: day numbers only, no locale-dependent input, so
 * the field always ends up showing e.g. 05/01/2027 rather than the browser's
 * native date format. Public holidays get a small dot.
 */
export function MonthCalendar({ value, onSelect, className }: MonthCalendarProps) {
  const today = todayString();

  // Start on the month that contains the current value (or this month).
  const initialView = useMemo(() => {
    const focus = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : today;
    return { year: Number(focus.slice(0, 4)), month: Number(focus.slice(5, 7)) - 1 };
  }, [value, today]);

  const [view, setView] = useState(initialView);

  const leadingBlanks = useMemo(
    () => new Date(Date.UTC(view.year, view.month, 1)).getUTCDay(),
    [view],
  );
  const totalDays = useMemo(() => daysInMonth(view.year, view.month), [view]);

  const shift = (delta: number) => {
    const next = new Date(Date.UTC(view.year, view.month + delta, 1));
    setView({ year: next.getUTCFullYear(), month: next.getUTCMonth() });
  };

  const monthPrefix = `${view.year}-${pad(view.month + 1)}`;

  return (
    <div className={cn("grid gap-2 p-3", className)}>
      <div className="flex items-center justify-between gap-1">
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => shift(-1)}>
          <ChevronLeft />
        </Button>
        <p className="text-sm font-semibold tracking-tight" aria-live="polite">
          {formatMonthTitle(view.year, view.month)}
        </p>
        <Button type="button" variant="ghost" size="icon-sm" aria-label="Next month" onClick={() => shift(1)}>
          <ChevronRight />
        </Button>
      </div>

      <div className="grid grid-cols-7 text-center text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
        {WEEKDAY_LABELS.map((label) => (
          <span key={label}>{label}</span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-0.5">
        {Array.from({ length: leadingBlanks }, (_, index) => (
          <span key={`blank-${index}`} />
        ))}
        {Array.from({ length: totalDays }, (_, index) => {
          const day = index + 1;
          const iso = `${monthPrefix}-${pad(day)}`;
          const holiday = getPublicHoliday(iso);
          const isSelected = iso === value;
          const isToday = iso === today;

          const label = `${day} ${formatMonthTitle(view.year, view.month)}`;
          const suffix = holiday ? `, Singapore public holiday: ${holiday.name}` : "";

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelect(iso)}
              aria-current={isSelected ? "date" : undefined}
              aria-label={`${label}${suffix}${isToday ? ", today" : ""}`}
              title={holiday ? `${holiday.name}${holiday.inLieu ? " (in lieu)" : ""}` : undefined}
              className={cn(
                "relative grid size-8 place-items-center rounded-md text-sm tabular-nums transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
                isSelected
                  ? "bg-primary font-semibold text-primary-foreground"
                  : "hover:bg-accent hover:text-accent-foreground",
                !isSelected && isToday && "border border-teal-600/40 font-semibold text-teal-900 dark:border-teal-300/40 dark:text-teal-100",
              )}
            >
              {day}
              {holiday && (
                <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-rose-500" aria-hidden />
              )}
            </button>
          );
        })}
      </div>

      <p className="text-center text-[11px] text-muted-foreground">
        Pick a day — it is saved as DD/MM/YYYY. Dots mark Singapore public holidays.
      </p>
    </div>
  );
}

export default MonthCalendar;
