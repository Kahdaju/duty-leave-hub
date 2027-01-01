import { useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Loader2, Plus, RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/DateField";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/useToast";
import {
  useCreateLeaveSlotOverride,
  useDeleteLeaveSlotOverride,
  useLeaveSlotOverrides,
  useRotation,
  useUpdateRotation,
} from "@/hooks/useDutyData";
import { formatDateDMY, formatDateLong, formatDateShort, parseDateDMY, todayString } from "@/lib/dates";
import {
  DEFAULT_ROTATION,
  MAX_LEAVE_SLOTS_LIMIT,
  describeRotation,
  nextDutyDates,
  type RotationSettings,
} from "@/lib/rotation";
import { cn } from "@/lib/utils";

function RotationForm({ initial, onSaved }: { initial: RotationSettings; onSaved: () => void }) {
  const updateRotation = useUpdateRotation();
  const { toast } = useToast();

  // The anchor date is typed as DD/MM/YYYY; the ISO value is derived below.
  const [anchorText, setAnchorText] = useState(formatDateDMY(initial.anchor_date));
  const [onDays, setOnDays] = useState(String(initial.on_days));
  const [offDays, setOffDays] = useState(String(initial.off_days));
  const [maxSlotsText, setMaxSlotsText] = useState(String(initial.max_leave_slots));
  const [error, setError] = useState<string | null>(null);

  const anchorDate = parseDateDMY(anchorText);

  const candidate: RotationSettings = {
    anchor_date: anchorDate ?? "",
    on_days: Number(onDays),
    off_days: Number(offDays),
    max_leave_slots: Number(maxSlotsText),
  };

  const slotsValid =
    maxSlotsText.trim() !== "" &&
    Number.isInteger(candidate.max_leave_slots) &&
    candidate.max_leave_slots >= 0 &&
    candidate.max_leave_slots <= MAX_LEAVE_SLOTS_LIMIT;

  const valid =
    anchorDate !== null &&
    Number.isInteger(candidate.on_days) &&
    candidate.on_days >= 1 &&
    candidate.on_days <= 14 &&
    Number.isInteger(candidate.off_days) &&
    candidate.off_days >= 1 &&
    candidate.off_days <= 28 &&
    slotsValid;

  const dirty =
    anchorDate !== initial.anchor_date ||
    candidate.on_days !== initial.on_days ||
    candidate.off_days !== initial.off_days ||
    candidate.max_leave_slots !== initial.max_leave_slots;

  const preview = valid ? nextDutyDates(todayString(), 6, candidate) : [];

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!valid) {
      setError(
        "Check the fields: pick an anchor date, 1–14 duty days, 1–28 off days and 0–99 leave slots.",
      );
      return;
    }
    try {
      await updateRotation.mutateAsync(candidate);
      toast({
        title: "Schedule settings updated",
        description: `${describeRotation(candidate)} · ${candidate.max_leave_slots} leave slot${candidate.max_leave_slots === 1 ? "" : "s"} per duty day · first duty day ${formatDateLong(candidate.anchor_date)}`,
      });
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the settings. Please try again.");
    }
  };

  return (
    <form onSubmit={handleSave} noValidate className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-[1.3fr_1fr_1fr]">
        <div className="grid gap-2">
          <Label htmlFor="rotation-anchor">First duty day</Label>
          <DateField
            id="rotation-anchor"
            value={anchorText}
            onValueChange={setAnchorText}
            invalid={anchorDate === null}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rotation-on">Duty days on</Label>
          <Input
            id="rotation-on"
            type="number"
            inputMode="numeric"
            min={1}
            max={14}
            step={1}
            value={onDays}
            aria-invalid={!(candidate.on_days >= 1 && candidate.on_days <= 14)}
            onChange={(event) => setOnDays(event.target.value)}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rotation-off">Days off</Label>
          <Input
            id="rotation-off"
            type="number"
            inputMode="numeric"
            min={1}
            max={28}
            step={1}
            value={offDays}
            aria-invalid={!(candidate.off_days >= 1 && candidate.off_days <= 28)}
            onChange={(event) => setOffDays(event.target.value)}
          />
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        One &quot;day&quot; is 24 hours. The default is 1 duty day on, 2 days off — 24 hours on shift followed by
        48 hours off — with the first duty day on 2 January 2027.
      </p>

      <div className="grid gap-2 rounded-xl border px-4 py-3">
        <Label htmlFor="rotation-slots" className="font-semibold">
          Maximum leave slots per duty day
        </Label>
        <div className="flex flex-wrap items-center gap-3">
          <Input
            id="rotation-slots"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_LEAVE_SLOTS_LIMIT}
            step={1}
            value={maxSlotsText}
            className="w-24"
            aria-invalid={!slotsValid}
            aria-describedby="rotation-slots-hint"
            onChange={(event) => setMaxSlotsText(event.target.value)}
          />
          <span className="text-sm text-muted-foreground">people on leave per duty day</span>
        </div>
        <p id="rotation-slots-hint" className="text-sm text-muted-foreground">
          Up to this many people can be on leave on the same duty day (pending and approved requests both hold
          a slot). Any request that would go over the limit is <span className="font-medium text-foreground">auto-rejected</span>{" "}
          with a note saying which duty days were full. Set 0 to allow no leave at all. Changing this does not
          change requests that already exist.
        </p>
      </div>

      <div
        className={cn(
          "rounded-xl border px-4 py-3 text-sm",
          valid
            ? "bg-muted/40"
            : "border-amber-300/80 bg-amber-50 text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-100",
        )}
      >
        {valid ? (
          <>
            <p className="font-medium">
              {describeRotation(candidate)} · {24 * (candidate.on_days + candidate.off_days)}-hour cycle ·{" "}
              {candidate.max_leave_slots} leave slot{candidate.max_leave_slots === 1 ? "" : "s"} per duty day
            </p>
            <p className="mt-1 text-muted-foreground">Next duty days from today:</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {preview.map((date) => (
                <li
                  key={date}
                  className="rounded-full border border-teal-700/20 bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-900 tabular-nums dark:border-teal-300/20 dark:bg-teal-400/10 dark:text-teal-100"
                >
                  {formatDateShort(date)}
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
            Enter a valid anchor date and whole numbers of days to preview the schedule.
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!dirty || updateRotation.isPending}>
          {updateRotation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null}
          Save settings
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={updateRotation.isPending}
          onClick={() => {
            setAnchorText(formatDateDMY(DEFAULT_ROTATION.anchor_date));
            setOnDays(String(DEFAULT_ROTATION.on_days));
            setOffDays(String(DEFAULT_ROTATION.off_days));
            setMaxSlotsText(String(DEFAULT_ROTATION.max_leave_slots));
          }}
        >
          <RotateCcw aria-hidden />
          Reset to 24 / 48
        </Button>
      </div>
    </form>
  );
}

/**
 * Date-range changes to the leave-slot limit: an admin can raise or lower the
 * number of slots for a specific span of dates (e.g. more during a quiet
 * period, fewer during an exercise). Saved immediately, separate from the
 * rotation form above.
 */
function SlotOverridesSection() {
  const { data: overrides = [], isLoading } = useLeaveSlotOverrides();
  const { data: rotation } = useRotation();
  const createOverride = useCreateLeaveSlotOverride();
  const deleteOverride = useDeleteLeaveSlotOverride();
  const { toast } = useToast();

  const defaultLimit = (rotation ?? DEFAULT_ROTATION).max_leave_slots;

  const [startText, setStartText] = useState("");
  const [endText, setEndText] = useState("");
  const [slotsText, setSlotsText] = useState("");
  const [error, setError] = useState<string | null>(null);

  const startDate = parseDateDMY(startText);
  const endDate = parseDateDMY(endText);
  const slots = Number(slotsText);
  const slotsValid =
    slotsText.trim() !== "" && Number.isInteger(slots) && slots >= 0 && slots <= MAX_LEAVE_SLOTS_LIMIT;

  const overlap = useMemo(() => {
    if (!startDate || !endDate || endDate < startDate) return null;
    return overrides.find((o) => o.start_date <= endDate && o.end_date >= startDate) ?? null;
  }, [overrides, startDate, endDate]);

  const validationError = !startText.trim() || !endText.trim()
    ? "Enter a first and a last day as DD/MM/YYYY."
    : !startDate
      ? "The first day isn't a valid date. Use DD/MM/YYYY."
      : !endDate
        ? "The last day isn't a valid date. Use DD/MM/YYYY."
        : endDate < startDate
          ? "The last day can't be before the first day."
          : !slotsValid
            ? "Enter the number of leave slots (0–99)."
            : overlap
              ? `That range overlaps the change from ${formatDateDMY(overlap.start_date)} to ${formatDateDMY(overlap.end_date)} (${overlap.max_slots} slot${overlap.max_slots === 1 ? "" : "s"}). Delete that one first.`
              : null;

  const hasInput = Boolean(startText.trim() || endText.trim() || slotsText.trim());

  const handleAdd = async () => {
    setError(null);
    if (validationError || !startDate || !endDate) {
      setError(validationError ?? "Check the dates and the number of slots.");
      return;
    }
    try {
      await createOverride.mutateAsync({ start_date: startDate, end_date: endDate, max_slots: slots });
      toast({
        title: "Leave slot change added",
        description: `${formatDateDMY(startDate)} – ${formatDateDMY(endDate)} · ${slots} slot${slots === 1 ? "" : "s"} per duty day`,
      });
      setStartText("");
      setEndText("");
      setSlotsText("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the change. Please try again.");
    }
  };

  const handleDelete = async (id: string, label: string) => {
    setError(null);
    try {
      await deleteOverride.mutateAsync(id);
      toast({ title: "Leave slot change removed", description: label });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove the change. Please try again.");
    }
  };

  return (
    <div className="grid gap-3 rounded-xl border px-4 py-3">
      <div className="grid gap-1">
        <p className="text-sm font-semibold">Leave slot changes by date range</p>
        <p className="text-sm text-muted-foreground">
          Raise or lower the number of leave slots for specific dates — more slots for a quiet period, fewer
          during an exercise. Duty days outside these ranges use the default of {defaultLimit}{" "}
          slot{defaultLimit === 1 ? "" : "s"}. Auto-reject uses the limit that applies on each duty day.
        </p>
        <p className="text-xs text-muted-foreground">
          This needs one extra database object (<code className="rounded bg-muted px-1">leave_slot_overrides</code>).
          If saving fails with "Could not find the table", run{" "}
          <code className="rounded bg-muted px-1">supabase/migrations/2026-12-31_slot_overrides.sql</code> in the
          Supabase SQL Editor once, then try again.
        </p>
      </div>

      {overrides.length > 0 ? (
        <ul className="grid gap-1.5">
          {overrides.map((override) => {
            const delta = override.max_slots - defaultLimit;
            const label = `${formatDateDMY(override.start_date)} – ${formatDateDMY(override.end_date)}`;
            return (
              <li
                key={override.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-sm"
              >
                <span className="font-medium tabular-nums">{label}</span>
                <span className="flex items-center gap-2">
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums",
                      delta > 0
                        ? "bg-teal-100 text-teal-900 dark:bg-teal-400/15 dark:text-teal-100"
                        : delta < 0
                          ? "bg-amber-100 text-amber-900 dark:bg-amber-400/15 dark:text-amber-100"
                          : "bg-muted text-muted-foreground",
                    )}
                  >
                    {override.max_slots} slot{override.max_slots === 1 ? "" : "s"}
                    {delta !== 0 ? ` (${delta > 0 ? "+" : "-"}${Math.abs(delta)})` : ""}
                  </span>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    aria-label={`Delete leave slot change ${label}`}
                    className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                    disabled={deleteOverride.isPending}
                    onClick={() =>
                      void handleDelete(override.id, `${label} · ${override.max_slots} slot${override.max_slots === 1 ? "" : "s"}`)
                    }
                  >
                    <Trash2 />
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed px-3 py-2 text-sm text-muted-foreground">
          {isLoading ? "Loading…" : "No date-range changes — every duty day uses the default."}
        </p>
      )}

      <div className="grid gap-3 border-t pt-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div className="grid gap-2">
          <Label htmlFor="override-start">From (DD/MM/YYYY)</Label>
          <DateField id="override-start" value={startText} onValueChange={setStartText} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="override-end">To (DD/MM/YYYY)</Label>
          <DateField id="override-end" value={endText} onValueChange={setEndText} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="override-slots">Slots</Label>
          <Input
            id="override-slots"
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_LEAVE_SLOTS_LIMIT}
            step={1}
            value={slotsText}
            className="w-24"
            onChange={(event) => setSlotsText(event.target.value)}
          />
        </div>
      </div>

      {(error ?? (hasInput ? validationError : null)) && (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error ?? validationError}
        </p>
      )}

      <div>
        <Button type="button" size="sm" onClick={() => void handleAdd()} disabled={createOverride.isPending}>
          {createOverride.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
          Add date range
        </Button>
      </div>
    </div>
  );
}

/** Admin dialog for the on/off rotation pattern (opened from the Admin menu). */
export function RotationSettingsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data } = useRotation();
  const rotation = data ?? DEFAULT_ROTATION;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Radix unmounts the content when the dialog closes, so the form below
          starts from the stored settings every time it is opened. */}
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle className="text-xl">Schedule settings</DialogTitle>
          <DialogDescription>
            The duty rotation, and how many people may be on leave on the same duty day.
          </DialogDescription>
        </DialogHeader>
        <RotationForm
          // Remount when the stored settings change so the fields stay in sync.
          key={`${rotation.anchor_date}-${rotation.on_days}-${rotation.off_days}-${rotation.max_leave_slots}`}
          initial={rotation}
          onSaved={() => onOpenChange(false)}
        />
        <SlotOverridesSection />
      </DialogContent>
    </Dialog>
  );
}

export default RotationSettingsDialog;
