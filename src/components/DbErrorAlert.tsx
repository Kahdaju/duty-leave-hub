import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

/**
 * Error banner for a failed data load, with a retry that refetches every
 * duty-hub query at once. The message is whatever the data layer reported
 * (for example the 10-second timeout explanation from `api.ts`).
 */
export function DbErrorAlert({ title, message }: { title: string; message: string | null }) {
  const queryClient = useQueryClient();
  const [retrying, setRetrying] = useState(false);

  const retry = async () => {
    setRetrying(true);
    try {
      await queryClient.invalidateQueries({ queryKey: ["dutyhub"] });
    } finally {
      setRetrying(false);
    }
  };

  return (
    <Alert variant="destructive">
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <span className="min-w-0">{message ?? "Please try again in a moment."}</span>
        <Button
          size="sm"
          variant="outline"
          className="shrink-0 text-foreground"
          onClick={() => void retry()}
          disabled={retrying}
        >
          {retrying ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
          Try again
        </Button>
      </AlertDescription>
    </Alert>
  );
}

export default DbErrorAlert;
