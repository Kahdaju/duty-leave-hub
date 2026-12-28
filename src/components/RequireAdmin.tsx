import type { ReactNode } from "react";
import { LockKeyhole } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AdminSignInButton } from "@/components/AdminSignInDialog";
import { useAdminAuth } from "@/hooks/useAdminAuth";

/**
 * Route guard for admin-only pages. Guests see a short explanation and the
 * admin sign-in button instead of the page.
 */
export function RequireAdmin({ title, children }: { title: string; children: ReactNode }) {
  const { ready, isAdmin } = useAdminAuth();

  if (!ready) {
    return (
      <div className="grid gap-6">
        <Skeleton className="h-28 max-w-xl rounded-xl" />
        <Skeleton className="h-64 rounded-xl" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <Card className="mx-auto max-w-lg border-dashed shadow-none">
        <CardContent className="grid justify-items-center gap-3 px-6 py-14 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-muted text-muted-foreground">
            <LockKeyhole className="size-6" aria-hidden />
          </span>
          <p className="text-[11px] font-semibold tracking-[0.18em] text-teal-700 uppercase dark:text-teal-300">
            Admins only
          </p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">This page is for admins</h1>
          <p className="max-w-sm text-sm text-muted-foreground">
            The {title} page is only available to signed-in admins. Guests can still view the duty schedule and
            request leave from the Schedule page.
          </p>
          <AdminSignInButton className="mt-2">Admin sign in</AdminSignInButton>
        </CardContent>
      </Card>
    );
  }

  return <>{children}</>;
}

export default RequireAdmin;
