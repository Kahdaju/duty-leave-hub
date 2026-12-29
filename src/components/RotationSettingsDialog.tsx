import { useState, type FormEvent } from "react";
import { AlertTriangle, Loader2, RotateCcw } from "lucide-react";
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
import { useRotation, useUpdateRotation } from "@/hooks/useDutyData";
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
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        {open && (
          <>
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
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default RotationSettingsDialog;
