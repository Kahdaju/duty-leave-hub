import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw, WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { cn } from "@/lib/utils";

/** How long a page may sit in its loading state before we explain what's going on. */
export const SLOW_AFTER_MS = 6000;

/**
 * Shown under a loading skeleton when the data takes unusually long to arrive
 * (typically a Supabase project that is unreachable or waking up), with a
 * one-click retry. Renders nothing until the wait becomes noticeably long.
 */
export function SlowConnectionNote({ active, className }: { active: boolean; className?: string }) {
  const [slow, setSlow] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const queryClient = useQueryClient();
  const { mode } = useAdminAuth();

  useEffect(() => {
    if (!active) {
      // Clear the flag shortly after loading finishes so the next slow load
      // starts its countdown from scratch.
      const reset = setTimeout(() => setSlow(false), 0);
      return () => clearTimeout(reset);
    }
    const timer = setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, [active]);

  if (!active || !slow) return null;

  const retry = async () => {
    setRetrying(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ["dutyhub"] });
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        "flex flex-wrap items-start gap-3 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-100",
        className,
      )}
    >
      <WifiOff className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Still waiting for the database…</p>
        <p className="mt-0.5">
          {mode === "supabase"
            ? "This is taking longer than usual. A free Supabase project pauses after a week of inactivity and can take up to a minute to wake up on the first request — or your connection to supabase.co may be slow. Try again in a moment, and check the Admin page for a response-time reading."
            : "This is taking longer than usual. Try reloading the page."}
        </p>
      </div>
      <Button size="sm" variant="outline" onClick={() => void retry()} disabled={retrying}>
        {retrying ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
        Try again
      </Button>
    </div>
  );
}

export default SlowConnectionNote;
