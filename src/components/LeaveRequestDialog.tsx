import { useMemo, useState, type ReactNode } from "react";
import { AlertTriangle, CalendarPlus, Info, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { DateField } from "@/components/DateField";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/useToast";
import { useCreateLeaveRequest, useLeaveRequests, useLeaveSlotOverrides, usePersonnel, useRotation } from "@/hooks/useDutyData";
import { formatDateDMY, formatDateRange, formatDateShort, parseDateDMY, todayString } from "@/lib/dates";
import { fullDutyDates, makeSlotLimit, slotsTakenOn } from "@/lib/leaveSlots";
import { DEFAULT_ROTATION, describeRotation, dutyDatesInRange, nextDutyDates } from "@/lib/rotation";
import type { LeaveRequest } from "@/lib/types";
import { cn } from "@/lib/utils";

const MAX_REASON = 500;

function overlappingDutyDates(
  requests: LeaveRequest[],
  personnelId: string,
  status: LeaveRequest["status"],
  dutyDates: string[],
): string[] {
  if (!personnelId || dutyDates.length === 0) return [];
  const covered = new Set(dutyDates);
  const hits = new Set<string>();
  for (const request of requests) {
    if (request.personnel_id !== personnelId || request.status !== status) continue;
    const start = request.start_date;
    const end = request.end_date;
    for (const date of covered) {
      if (date >= start && date <= end) hits.add(date);
    }
  }
  return dutyDates.filter((date) => hits.has(date));
}

interface RequestFormProps {
  defaultDate?: string;
  defaultPersonnelId?: string;
  onDone: () => void;
  onCancel: () => void;
}

function RequestForm({ defaultDate, defaultPersonnelId, onDone, onCancel }: RequestFormProps) {
  const { data: personnel, isLoading: personnelLoading } = usePersonnel();
  const { data: requests = [] } = useLeaveRequests();
  const { data: rotation } = useRotation();
  const activeRotation = rotation ?? DEFAULT_ROTATION;

  const createRequest = useCreateLeaveRequest();
  const { toast } = useToast();

  const today = todayString();
  const initialText = formatDateDMY(defaultDate ?? today);

  const [personnelId, setPersonnelId] = useState(defaultPersonnelId ?? "");
  // Dates are typed and displayed as DD/MM/YYYY; the ISO value is derived below.
  const [startText, setStartText] = useState(initialText);
  const [endText, setEndText] = useState(initialText);
  const [goingOverseas, setGoingOverseas] = useState(false);
  const [ptlsStartText, setPtlsStartText] = useState("");
  const [ptlsEndText, setPtlsEndText] = useState("");
  const [reason, setReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const startDate = parseDateDMY(startText);
  const endDate = parseDateDMY(endText);
  const ptlsStartDate = parseDateDMY(ptlsStartText);
  const ptlsEndDate = parseDateDMY(ptlsEndText);

  const roster = useMemo(() => {
    const list = personnel ?? [];
    const selectable = list.filter((p) => p.active || p.id === personnelId);
    return selectable.sort((a, b) => a.name.localeCompare(b.name));
  }, [personnel, personnelId]);

  const dateErrorMessage = useMemo(() => {
    if (!startText.trim() || !endText.trim()) return "Enter both a first and a last day as DD/MM/YYYY.";
    if (!startDate) return "The first day isn't a valid date. Use DD/MM/YYYY.";
    if (!endDate) return "The last day isn't a valid date. Use DD/MM/YYYY.";
    if (endDate < startDate) return "The last day can't be before the first day.";
    if (startDate < today) return "The first day can't be in the past.";
    return null;
  }, [startText, endText, startDate, endDate, today]);

  const datesValid = dateErrorMessage === null;

  const ptlsErrorMessage = useMemo(() => {
    if (!goingOverseas) return null;
    if (!ptlsStartText.trim() || !ptlsEndText.trim()) {
      return "Enter both the PTLS start and end dates as DD/MM/YYYY.";
    }
    if (!ptlsStartDate) return "The PTLS start date isn't a valid date. Use DD/MM/YYYY.";
    if (!ptlsEndDate) return "The PTLS end date isn't a valid date. Use DD/MM/YYYY.";
    if (ptlsEndDate < ptlsStartDate) return "The PTLS end date can't be before the PTLS start date.";
    return null;
  }, [goingOverseas, ptlsStartText, ptlsEndText, ptlsStartDate, ptlsEndDate]);

  const dutyDates = useMemo(
    () => (datesValid && startDate && endDate ? dutyDatesInRange(startDate, endDate, activeRotation) : []),
    [datesValid, startDate, endDate, activeRotation],
  );

  // Leave slots: duty days whose slots are already all taken (pending + approved).
  // The limit per date comes from the rotation default, unless an admin set a
  // date-range override for it.
  const { data: slotOverrides = [] } = useLeaveSlotOverrides();
  const slotLimit = useMemo(
    () => makeSlotLimit(activeRotation, slotOverrides),
    [activeRotation, slotOverrides],
  );
  const fullDates = useMemo(
    () => fullDutyDates(dutyDates, requests, slotLimit),
    [dutyDates, requests, slotLimit],
  );

  const approvedConflicts = useMemo(
    () => overlappingDutyDates(requests, personnelId, "approved", dutyDates),
    [requests, personnelId, dutyDates],
  );

  const pendingConflicts = useMemo(
    () => overlappingDutyDates(requests, personnelId, "pending", dutyDates),
    [requests, personnelId, dutyDates],
  );

  const selectedPerson = (personnel ?? []).find((p) => p.id === personnelId);

  const handleStartChange = (text: string) => {
    setStartText(text);
    const iso = parseDateDMY(text);
    const currentEnd = parseDateDMY(endText);
    // Keep the end date from dropping behind the start date.
    if (iso && (!currentEnd || currentEnd < iso)) setEndText(text);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (!personnelId) {
      setFormError("Choose who the leave is for.");
      return;
    }
    if (dateErrorMessage || !startDate || !endDate) {
      setFormError(dateErrorMessage ?? "Check the dates.");
      return;
    }
    if (dutyDates.length === 0) {
      setFormError("That range doesn't include a duty day, so there's no duty leave to request.");
      return;
    }
    if (goingOverseas && (ptlsErrorMessage || !ptlsStartDate || !ptlsEndDate)) {
      setFormError(ptlsErrorMessage ?? "Check the PTLS dates.");
      return;
    }

    try {
      const created = await createRequest.mutateAsync({
        personnel_id: personnelId,
        start_date: startDate,
        end_date: endDate,
        reason: reason.trim() || null,
        going_overseas: goingOverseas,
        ptls_start_date: goingOverseas ? ptlsStartDate : null,
        ptls_end_date: goingOverseas ? ptlsEndDate : null,
      });
      const summary = `${selectedPerson?.name ?? "Request"} · ${formatDateRange(startDate, endDate)}`;

      if (created.status === "rejected") {
        // No leave slots left on one of the duty days — auto-rejected.
        toast({
          title: "Request auto-rejected",
          description:
            created.admin_note ??
            "No leave slots left for those duty days.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Leave request submitted",
          description: `${summary}${
            goingOverseas && ptlsStartDate && ptlsEndDate
              ? ` · overseas, PTLS ${ptlsStartText}–${ptlsEndText}`
              : ""
          } — pending admin review.`,
        });
      }
      onDone();
    } catch (error) {
      const message = error instanceof Error ? error.message : "Something went wrong. Please try again.";
      setFormError(message);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle className="text-xl">Request duty leave</DialogTitle>
        <DialogDescription>
          Pick the person and the days they need off. An admin will approve or reject the request.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <Label htmlFor="leave-personnel">Personnel</Label>
        <select
          id="leave-personnel"
          value={personnelId}
          required
          disabled={personnelLoading || roster.length === 0}
          aria-invalid={!personnelId && Boolean(formError)}
          onChange={(event) => setPersonnelId(event.target.value)}
          className={cn(
            "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base shadow-xs transition-[color,box-shadow] outline-none",
            "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            "disabled:cursor-not-allowed disabled:opacity-50",
            "aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 md:text-sm dark:bg-input/30",
            !personnelId && "text-muted-foreground",
          )}
        >
          <option value="" disabled>
            {personnelLoading ? "Loading roster…" : "Select a person"}
          </option>
          {roster.map((person) => (
            <option key={person.id} value={person.id}>
              {person.name}
              {person.role ? ` · ${person.role}` : ""}
            </option>
          ))}
        </select>
        {!personnelLoading && roster.length === 0 && (
          <p className="text-sm text-muted-foreground">
            Nobody is on the roster yet. An admin needs to add personnel first.
          </p>
        )}
      </div>

      <div className="grid gap-2">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="grid gap-2">
            <Label htmlFor="leave-start">First day</Label>
            <DateField
              id="leave-start"
              value={startText}
              onValueChange={handleStartChange}
              invalid={Boolean(dateErrorMessage)}
            />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="leave-end">Last day</Label>
            <DateField
              id="leave-end"
              value={endText}
              onValueChange={setEndText}
              invalid={Boolean(dateErrorMessage)}
            />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          Enter dates as DD/MM/YYYY — e.g. 02/01/2027 for 2 January 2027.
        </p>
      </div>

      <div
        className={cn(
          "rounded-xl border px-4 py-3 text-sm",
          dateErrorMessage || dutyDates.length === 0
            ? "border-amber-300/80 bg-amber-50 text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-100"
            : "border-teal-600/20 bg-teal-50/70 text-teal-950 dark:border-teal-400/25 dark:bg-teal-400/10 dark:text-teal-100",
        )}
        aria-live="polite"
      >
        {dateErrorMessage ? (
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            {dateErrorMessage}
          </p>
        ) : dutyDates.length === 0 ? (
          <p className="flex items-start gap-2">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <span>
              No duty days fall in this range. The rotation is {describeRotation(activeRotation)} — widen the range
              until it includes a duty day.
            </span>
          </p>
        ) : (
          <>
            <p className="font-medium">
              Covers {dutyDates.length} duty day{dutyDates.length === 1 ? "" : "s"}
            </p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {dutyDates.slice(0, 12).map((date) => {
                const limit = slotLimit(date);
                const taken = slotsTakenOn(date, requests);
                const isFull = taken >= limit;
                return (
                  <li
                    key={date}
                    title={`${taken} of ${limit} leave slots used`}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-xs font-medium tabular-nums",
                      isFull
                        ? "border-rose-400/70 bg-rose-50 text-rose-900 dark:border-rose-300/40 dark:bg-rose-400/15 dark:text-rose-100"
                        : "border-teal-700/20 bg-white/80 text-teal-900 dark:border-teal-300/25 dark:bg-teal-950/40 dark:text-teal-100",
                    )}
                  >
                    {formatDateShort(date)} · {taken}/{limit}
                  </li>
                );
              })}
              {dutyDates.length > 12 && (
                <li className="px-1 py-0.5 text-xs font-medium">+{dutyDates.length - 12} more</li>
              )}
            </ul>
            <p className="mt-2 text-xs opacity-80">
              Leave slots are shown as used/total for each duty day.
            </p>

            {fullDates.length > 0 && (
              <p className="mt-3 flex items-start gap-2 font-medium text-rose-800 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  No leave slots left on {fullDates.map(formatDateShort).join(", ")}. Submitting this request will{" "}
                  <span className="font-bold">auto-reject</span> it.
                </span>
              </p>
            )}

            {approvedConflicts.length > 0 && (
              <p className="mt-3 flex items-start gap-2 text-rose-800 dark:text-rose-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>
                  {selectedPerson?.name ?? "This person"} already has approved leave on{" "}
                  {approvedConflicts.map(formatDateShort).join(", ")}.
                </span>
              </p>
            )}
            {pendingConflicts.length > 0 && (
              <p className="mt-3 flex items-start gap-2">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                <span>A pending request already covers {pendingConflicts.map(formatDateShort).join(", ")}.</span>
              </p>
            )}
          </>
        )}
      </div>

      {/* Going overseas + PTLS dates ---------------------------------- */}
      <div className="rounded-xl border px-4 py-3">
        <div className="flex items-start gap-3">
          <Checkbox
            id="leave-overseas"
            checked={goingOverseas}
            onCheckedChange={(checked) => setGoingOverseas(checked === true)}
            className="mt-0.5"
          />
          <div className="grid gap-1">
            <Label htmlFor="leave-overseas" className="font-medium">
              Going Overseas
            </Label>
            <p className="text-sm text-muted-foreground">
              Tick this if you will be overseas during this leave. You&apos;ll need to give your PTLS dates.
            </p>
          </div>
        </div>

        {goingOverseas && (
          <div className="mt-4 grid gap-3 border-t pt-4">
            <p className="text-sm font-semibold">Enter PTLS Start and End date</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="grid gap-2">
                <Label htmlFor="ptls-start">PTLS start date</Label>
                <DateField
                  id="ptls-start"
                  value={ptlsStartText}
                  onValueChange={setPtlsStartText}
                  invalid={Boolean(ptlsErrorMessage)}
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="ptls-end">PTLS end date</Label>
                <DateField
                  id="ptls-end"
                  value={ptlsEndText}
                  onValueChange={setPtlsEndText}
                  invalid={Boolean(ptlsErrorMessage)}
                />
              </div>
            </div>

            {ptlsErrorMessage ? (
              <p className="flex items-start gap-2 text-sm text-amber-800 dark:text-amber-200">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {ptlsErrorMessage}
              </p>
            ) : (
              <p className="text-sm text-teal-800 dark:text-teal-200">
                PTLS period: {ptlsStartText} – {ptlsEndText}
              </p>
            )}
          </div>
        )}
      </div>

      <div className="grid gap-2">
        <div className="flex items-baseline justify-between gap-2">
          <Label htmlFor="leave-reason">Reason (optional)</Label>
          <span className="text-xs text-muted-foreground">
            {reason.length}/{MAX_REASON}
          </span>
        </div>
        <Textarea
          id="leave-reason"
          value={reason}
          maxLength={MAX_REASON}
          rows={3}
          placeholder="e.g. Family event, medical appointment…"
          onChange={(event) => setReason(event.target.value)}
        />
      </div>

      {formError && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {formError}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel} disabled={createRequest.isPending}>
          Cancel
        </Button>
        <Button type="submit" disabled={createRequest.isPending || roster.length === 0}>
          {createRequest.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <CalendarPlus aria-hidden />}
          {createRequest.isPending ? "Submitting…" : "Submit request"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export interface LeaveRequestButtonProps {
  defaultDate?: string;
  defaultPersonnelId?: string;
  children?: ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
}

/** Opens the leave request form in a dialog. */
export function LeaveRequestButton({
  defaultDate,
  defaultPersonnelId,
  children,
  variant = "default",
  size = "default",
  className,
}: LeaveRequestButtonProps) {
  const [open, setOpen] = useState(false);
  const { data: rotation } = useRotation();

  // With no specific day chosen, start on the next duty day rather than today
  // (today is an off-duty day two times out of three).
  const initialDate =
    defaultDate ?? nextDutyDates(todayString(), 1, rotation ?? DEFAULT_ROTATION)[0] ?? todayString();

  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        <CalendarPlus aria-hidden />
        {children ?? "Request leave"}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <RequestForm
            defaultDate={initialDate}
            defaultPersonnelId={defaultPersonnelId}
            onDone={() => setOpen(false)}
            onCancel={() => setOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}

export default LeaveRequestButton;
