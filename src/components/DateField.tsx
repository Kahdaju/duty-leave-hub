import { useState } from "react";
import { CalendarDays } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MonthCalendar } from "@/components/MonthCalendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { formatDateDMY, maskDMYInput, parseDateDMY } from "@/lib/dates";
import { cn } from "@/lib/utils";

export interface DateFieldProps {
  id?: string;
  /** Text in `DD/MM/YYYY` form (it may be partially typed). */
  value: string;
  /** Receives the masked `DD/MM/YYYY` text after every keystroke or pick. */
  onValueChange: (text: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  className?: string;
  placeholder?: string;
  "aria-describedby"?: string;
}

/**
 * Date entry that always displays and accepts **DD/MM/YYYY**, regardless of the
 * browser's locale (native date inputs follow the OS language, so they can show
 * MM/DD/YYYY). Type the digits — they are masked into DD/MM/YYYY as you type —
 * or press the calendar button to pick a day from the built-in month grid.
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
  const [open, setOpen] = useState(false);
  const iso = parseDateDMY(value) ?? "";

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

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            disabled={disabled}
            aria-label="Choose a date from the calendar"
            aria-haspopup="dialog"
            className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground"
          >
            <CalendarDays aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={6} className="w-auto p-0">
          <MonthCalendar
            value={iso}
            onSelect={(date) => {
              onValueChange(formatDateDMY(date));
              setOpen(false);
            }}
          />
        </PopoverContent>
      </Popover>
    </div>
  );
}

export default DateField;
