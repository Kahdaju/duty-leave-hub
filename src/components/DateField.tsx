import { useRef } from "react";
import { CalendarDays } from "lucide-react";
import { Input } from "@/components/ui/input";
import { formatDateDMY, maskDMYInput, parseDateDMY } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface DateFieldProps {
  id?: string;
  /** Text in `DD/MM/YYYY` form (it may be partially typed). */
  value: string;
  /** Receives the masked `DD/MM/YYYY` text after every keystroke. */
  onValueChange: (text: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  placeholder?: string;
  "aria-describedby"?: string;
}

/**
 * Date entry that always displays and accepts **DD/MM/YYYY**, regardless of
 * the browser's locale (native date inputs follow the OS language, so they
 * can show MM/DD/YYYY). The calendar button on the right opens the browser's
 * native date picker where supported; typing works everywhere.
 */
export function DateField({
  id,
  value,
  onValueChange,
  disabled,
  invalid,
  className,
  placeholder = "DD/MM/YYYY",
  "aria-describedby": describedBy,
}: DateFieldProps) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const iso = parseDateDMY(value) ?? "";

  const openPicker = () => {
    const picker = pickerRef.current;
    if (!picker) return;
    try {
      if (typeof picker.showPicker === "function") {
        picker.showPicker();
        return;
      }
    } catch {
      /* showPicker not allowed/supported — fall back to focusing the field */
    }
    picker.focus();
  };

  return (
    <div className={cn("relative", className)}>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        spellCheck={false}
        maxLength={10}
        placeholder={placeholder}
        value={value}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        onChange={(event) => onValueChange(maskDMYInput(event.target.value))}
        className="pr-10 tabular-nums"
      />

      <button
        type="button"
        tabIndex={-1}
        aria-label="Open calendar"
        disabled={disabled}
        onClick={openPicker}
        className="absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50"
      >
        <CalendarDays className="size-4" aria-hidden />
      </button>

      {/* Hidden native picker: its value is ISO, the visible field stays DD/MM/YYYY. */}
      <input
        ref={pickerRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        value={iso}
        onChange={(event) => {
          const picked = event.target.value;
          onValueChange(picked ? formatDateDMY(picked) : "");
        }}
        className="pointer-events-none absolute top-0 left-0 h-0 w-0 opacity-0"
      />
    </div>
  );
}

export default DateField;

