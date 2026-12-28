import { CheckCircle2, Clock3, XCircle } from "lucide-react";
import type { LeaveStatus } from "@/lib/types";
import { cn } from "@/lib/utils";

const STATUS_STYLES: Record<
  LeaveStatus,
  { label: string; className: string; Icon: typeof Clock3 }
> = {
  pending: {
    label: "Pending",
    className:
      "border-amber-300/80 bg-amber-50 text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200",
    Icon: Clock3,
  },
  approved: {
    label: "Approved",
    className:
      "border-emerald-300/80 bg-emerald-50 text-emerald-900 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200",
    Icon: CheckCircle2,
  },
  rejected: {
    label: "Rejected",
    className:
      "border-rose-300/80 bg-rose-50 text-rose-900 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200",
    Icon: XCircle,
  },
};

export function RequestStatusBadge({
  status,
  className,
}: {
  status: LeaveStatus;
  className?: string;
}) {
  const { label, className: tone, Icon } = STATUS_STYLES[status];
  return (
    <span
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tone,
        className,
      )}
    >
      <Icon className="size-3.5" aria-hidden />
      {label}
    </span>
  );
}

export default RequestStatusBadge;
