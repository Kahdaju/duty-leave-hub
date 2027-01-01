import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import { usePersonnel, useRotation, useUpdateLeaveRequest } from "@/hooks/useDutyData";
import { formatDateDMY, formatDateRange, formatDateShort, parseDateDMY } from "@/lib/dates";
import { DEFAULT_ROTATION, describeRotation, dutyDatesInRange } from "@/lib/rotation";
import type { LeaveRequest, LeaveStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_OPTIONS: { value: LeaveStatus; label: string }[] = [
  { value: "pending", label: "Pending review" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
];

/**
 * Admin dialog for changing an existing leave request — including one that has
 * already been approved (dates, person, reason, overseas/PTLS, status, note).
 */
export function LeaveEditDialog({ request, onClose }: { request: LeaveRequest; onClose: () => void }) {
  const { data: personnel, isLoading } = usePersonnel();
  const { data: rotation } = useRotation();
  const activeRotation = rotation ?? DEFAULT_ROTATION;
  const update = useUpdateLeaveRequest();
  const { toast } = useToast();

  const roster = useMemo(
    () => [...(personnel ?? [])].sort((a, b) => a.name.localeCompare(b.name)),
    [personnel],
  );

  const [personnelId, setPersonnelId] = useState(request.personnel_id);
  const [startText, setStartText] = useState(formatDateDMY(request.start_date));
  const [endText, setEndText] = useState(formatDateDMY(request.end_date));
  const [status, setStatus] = useState<LeaveStatus>(request.status);
  const [reason, setReason] = useState(request.reason ?? "");
  const [adminNote, setAdminNote] = useState(request.admin_note ?? "");
  const [goingOverseas, setGoingOverseas] = useState(request.going_overseas);
  const [ptlsStartText, setPtlsStartText] = useState(
    request.ptls_start_date ? formatDateDMY(request.ptls_start_date) : "",
  );
  const [ptlsEndText, setPtlsEndText] = useState(
    request.ptls_end_date ? formatDateDMY(request.ptls_end_date) : "",
  );
  const [error, setError] = useState<string | null>(null);

  const startDate = parseDateDMY(startText);
  const endDate = parseDateDMY(endText);
  const ptlsStartDate = parseDateDMY(ptlsStartText);
  const ptlsEndDate = parseDateDMY(ptlsEndText);

  const datesValid = Boolean(startDate && endDate && endDate >= startDate);

  const dutyDates = useMemo(
    () => (datesValid && startDate && endDate ? dutyDatesInRange(startDate, endDate, activeRotation) : []),
    [datesValid, startDate, endDate, activeRotation],
  );

  const dateErrorMessage = !startText.trim() || !endText.trim()
    ? "Enter both a first and a last day as DD/MM/YYYY."
    : !startDate
      ? "The first day isn't a valid date. Use DD/MM/YYYY."
      : !endDate
        ? "The last day isn't a valid date. Use DD/MM/YYYY."
        : endDate < startDate
          ? "The last day can't be before the first day."
          : null;

  const ptlsErrorMessage = goingOverseas
    ? !ptlsStartText.trim() || !ptlsEndText.trim()
      ? "Enter both the PTLS start and end dates as DD/MM/YYYY."
      : !ptlsStartDate
        ? "The PTLS start date isn't a valid date. Use DD/MM/YYYY."
        : !ptlsEndDate
          ? "The PTLS end date isn't a valid date. Use DD/MM/YYYY."
          : ptlsEndDate < ptlsStartDate
            ? "The PTLS end date can't be before the PTLS start date."
            : null
    : null;

  const selectedPerson = (personnel ?? []).find((p) => p.id === personnelId);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (dateErrorMessage) {
      setError(dateErrorMessage);
      return;
    }
    if (!startDate || !endDate) return;
    if (ptlsErrorMessage) {
      setError(ptlsErrorMessage);
      return;
    }

    try {
      await update.mutateAsync({
        id: request.id,
        patch: {
          personnel_id: personnelId,
          start_date: startDate,
          end_date: endDate,
          reason,
          admin_note: adminNote,
          status,
          going_overseas: goingOverseas,
          ptls_start_date: goingOverseas ? ptlsStartDate : null,
          ptls_end_date: goingOverseas ? ptlsEndDate : null,
        },
      });
      toast({
        title: "Leave updated",
        description: `${selectedPerson?.name ?? "Request"} · ${formatDateRange(startDate, endDate)}${
          status === "approved" ? "" : ` — ${status}`
        }`,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the changes. Please try again.");
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && !update.isPending && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={handleSubmit} noValidate className="grid gap-5">
          <DialogHeader>
            <DialogTitle className="text-xl">Edit leave</DialogTitle>
            <DialogDescription>
              Correct the details of this leave — useful when plans change after approval. Saved immediately.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="edit-personnel">Personnel</Label>
            <select
              id="edit-personnel"
              value={personnelId}
              disabled={isLoading || roster.length === 0}
              onChange={(event) => setPersonnelId(event.target.value)}
              className={cn(
                "h-10 w-full min-w-0 rounded-md border border-input bg-background px-3 text-base shadow-xs transition-[color,box-shadow] outline-none",
                "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
                "disabled:cursor-not-allowed disabled:opacity-50 md:text-sm dark:bg-input/30",
              )}
            >
              {roster.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.name}
                  {person.role ? ` · ${person.role}` : ""}
                  {person.active ? "" : " (inactive)"}
                </option>
              ))}
            </select>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-2">
              <Label htmlFor="edit-start">First day</Label>
              <DateField
                id="edit-start"
                value={startText}
                invalid={Boolean(dateErrorMessage)}
                onValueChange={setStartText}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-end">Last day</Label>
              <DateField
                id="edit-end"
                value={endText}
                invalid={Boolean(dateErrorMessage)}
                onValueChange={setEndText}
              />
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">Enter dates as DD/MM/YYYY.</p>

          <div
            className={cn(
              "rounded-xl border px-4 py-3 text-sm",
              dateErrorMessage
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
            ) : (
              <>
                <p className="font-medium">
                  Covers {dutyDates.length} duty day{dutyDates.length === 1 ? "" : "s"}
                </p>
                <ul className="mt-2 flex flex-wrap gap-1.5">
                  {dutyDates.slice(0, 10).map((date) => (
                    <li
                      key={date}
                      className="rounded-full border border-teal-700/20 bg-white/80 px-2.5 py-0.5 text-xs font-medium text-teal-900 dark:border-teal-300/25 dark:bg-teal-950/40 dark:text-teal-100"
                    >
                      {formatDateShort(date)}
                    </li>
                  ))}
                  {dutyDates.length > 10 && (
                    <li className="px-1 py-0.5 text-xs font-medium">+{dutyDates.length - 10} more</li>
                  )}
                </ul>
              </>
            )}
          </div>

          <div className="grid gap-2 sm:max-w-xs">
            <Label htmlFor="edit-status">Status</Label>
            <select
              id="edit-status"
              value={status}
              onChange={(event) => setStatus(event.target.value as LeaveStatus)}
              className={cn(
                "h-10 w-full rounded-md border border-input bg-background px-3 text-base shadow-xs outline-none",
                "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 md:text-sm dark:bg-input/30",
              )}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted-foreground">
              The rotation is {describeRotation(activeRotation)}. Changing this does not re-check the leave-slot limit.
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-reason">Reason</Label>
            <Textarea
              id="edit-reason"
              value={reason}
              rows={2}
              maxLength={500}
              placeholder="e.g. Family event, medical appointment…"
              onChange={(event) => setReason(event.target.value)}
            />
          </div>

          <div className="rounded-xl border px-4 py-3">
            <label className="flex cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                checked={goingOverseas}
                onChange={(event) => setGoingOverseas(event.target.checked)}
                className="size-4 accent-teal-600"
              />
              <span className="text-sm font-medium">Going Overseas</span>
            </label>

            {goingOverseas && (
              <div className="mt-4 grid gap-3 border-t pt-4">
                <p className="text-sm font-semibold">Enter PTLS Start and End date</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="grid gap-2">
                    <Label htmlFor="edit-ptls-start">PTLS start date</Label>
                    <DateField
                      id="edit-ptls-start"
                      value={ptlsStartText}
                      invalid={Boolean(ptlsErrorMessage)}
                      onValueChange={setPtlsStartText}
                    />
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="edit-ptls-end">PTLS end date</Label>
                    <DateField
                      id="edit-ptls-end"
                      value={ptlsEndText}
                      invalid={Boolean(ptlsErrorMessage)}
                      onValueChange={setPtlsEndText}
                    />
                  </div>
                </div>
                {ptlsErrorMessage && (
                  <p className="flex items-start gap-2 text-sm text-amber-800 dark:text-amber-200">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {ptlsErrorMessage}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-note">Admin note (shown to everyone)</Label>
            <Textarea
              id="edit-note"
              value={adminNote}
              rows={2}
              maxLength={500}
              placeholder="e.g. Approved — cover arranged"
              onChange={(event) => setAdminNote(event.target.value)}
            />
          </div>

          {error && (
            <p role="alert" className="text-sm font-medium text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose} disabled={update.isPending}>
              Cancel
            </Button>
            <Button type="submit" disabled={update.isPending}>
              {update.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
              Save changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default LeaveEditDialog;
