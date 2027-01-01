import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RequestStatusBadge } from "@/components/RequestStatusBadge";
import { useLeaveRequests, usePersonnel, useRotation } from "@/hooks/useDutyData";
import { formatDateDMY, formatDateRange, isValidDateString, todayString } from "@/lib/dates";
import { DEFAULT_ROTATION, dutyDatesInRange } from "@/lib/rotation";
import { isWro } from "@/lib/dutyStrength";
import type { LeaveRequest, Personnel } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_ROWS = 25;

const DOT_TONE: Record<LeaveRequest["status"], string> = {
  pending: "bg-amber-500",
  approved: "bg-emerald-500",
  rejected: "bg-rose-500",
};

/** Parse `DD/MM/YYYY`, `D-M-YYYY` or `YYYY-MM-DD` into a `YYYY-MM-DD` date. */
function parseQueryDate(value: string): string | null {
  const trimmed = value.trim();
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const iso = `${isoMatch[1]}-${isoMatch[2].padStart(2, "0")}-${isoMatch[3].padStart(2, "0")}`;
    return isValidDateString(iso) ? iso : null;
  }
  const dayFirst = trimmed.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/);
  if (dayFirst) {
    const iso = `${dayFirst[3]}-${dayFirst[2].padStart(2, "0")}-${dayFirst[1].padStart(2, "0")}`;
    return isValidDateString(iso) ? iso : null;
  }
  return null;
}

interface LookupRow {
  request: LeaveRequest;
  person?: Personnel;
  dutyDates: string[];
  onDutyDay: boolean;
}

/**
 * "Check your leave" search for everyone (no sign-in needed). Type a name to
 * see that person's approved and pending leave, or a duty date such as
 * 05/01/2027 to see who is off on that day.
 */
export function LeaveLookup() {
  const { data: personnel = [], isLoading } = usePersonnel();
  const { data: requests = [] } = useLeaveRequests();
  const { data: rotation } = useRotation();
  const activeRotation = rotation ?? DEFAULT_ROTATION;

  const today = todayString();
  const [query, setQuery] = useState("");

  const personById = useMemo(() => {
    const map = new Map<string, Personnel>();
    for (const person of personnel) map.set(person.id, person);
    return map;
  }, [personnel]);

  const term = query.trim().toLowerCase();
  const searchedDate = useMemo(() => (term ? parseQueryDate(term) : null), [term]);

  const result = useMemo(() => {
    if (!term) return null;

    const rows: LookupRow[] = [];

    for (const request of requests) {
      const person = personById.get(request.personnel_id);

      if (searchedDate) {
        if (!(request.start_date <= searchedDate && request.end_date >= searchedDate)) continue;
      } else {
        const name = (person?.name ?? "").toLowerCase();
        if (!name.includes(term)) continue;
      }

      const dutyDates = dutyDatesInRange(request.start_date, request.end_date, activeRotation);
      rows.push({ request, person, dutyDates, onDutyDay: Boolean(searchedDate) });
    }

    // For a name search put upcoming leave first, then the newest past leave.
    if (!searchedDate) {
      rows.sort((a, b) => {
        const upcoming = Number(b.request.end_date >= today) - Number(a.request.end_date >= today);
        if (upcoming !== 0) return upcoming;
        return b.request.created_at.localeCompare(a.request.created_at);
      });
    }

    return { date: searchedDate, rows: rows.slice(0, MAX_ROWS) };
  }, [term, searchedDate, requests, personById, activeRotation, today]);

  const summary = (() => {
    if (!result) return null;
    const count = result.rows.length;
    const noun = count === 1 ? "request" : "requests";
    if (result.date) {
      const dutyDay = result.rows.some((row) => row.onDutyDay);
      return `${count} ${noun} cover${count === 1 ? "s" : ""} ${formatDateDMY(result.date)}${dutyDay ? " · a duty day" : ""}.`;
    }
    const uniquePeople = new Set(result.rows.map((row) => row.request.personnel_id));
    return uniquePeople.size > 1
      ? `${count} ${noun} found across ${uniquePeople.size} people — upcoming leave first.`
      : `${count} ${noun} — upcoming leave first.`;
  })();

  const renderRow = (row: LookupRow) => {
    const { request, person } = row;
    return (
      <li key={request.id} className="px-4 py-3 sm:px-6">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className={cn("size-2 shrink-0 rounded-full", DOT_TONE[request.status])} aria-hidden />
          <p className="text-sm font-medium">
            {person?.name ?? "Unknown"}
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
          {row.dutyDates.length} duty day{row.dutyDates.length === 1 ? "" : "s"}
          {row.dutyDates.length > 0 && (
            <span className="block text-xs">
              Duty days: {row.dutyDates.slice(0, 8).map(formatDateDMY).join(", ")}
              {row.dutyDates.length > 8 ? `, +${row.dutyDates.length - 8} more` : ""}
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
      </li>
    );
  };

  return (
    <section aria-label="Check your leave" className="overflow-hidden rounded-xl border bg-card">
      <div className="grid gap-3 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end sm:gap-5 sm:px-6">
        <div className="grid gap-1.5">
          <Label
            htmlFor="leave-lookup"
            className="text-[11px] font-semibold tracking-[0.14em] text-muted-foreground uppercase"
          >
            Check your leave
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden
            />
            <Input
              id="leave-lookup"
              type="search"
              autoComplete="off"
              value={query}
              placeholder="Your name, or a duty date like 05/01/2027"
              className="pr-9 pl-9"
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear the leave search"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-1.5 grid size-6 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
              >
                <X className="size-3.5" aria-hidden />
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground sm:max-w-xs">
          {isLoading
            ? "Loading the roster…"
            : "Type your name to see your approved and pending leave, or a duty date to see who is off that day."}
        </p>
      </div>

      {term && (
        <div className="border-t">
          <p className="px-4 py-2 text-xs text-muted-foreground sm:px-6" aria-live="polite">
            {summary}
          </p>
          {result && result.rows.length > 0 ? (
            <ul className="divide-y border-t">
              {result.rows.map(renderRow)}
            </ul>
          ) : (
            <p className="border-t px-4 py-4 text-sm text-muted-foreground sm:px-6">
              No leave found for “{query.trim()}”. Try your full name, or a date such as 05/01/2027.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

export default LeaveLookup;
