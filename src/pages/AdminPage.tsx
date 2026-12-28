import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useSeoMeta } from "@unhead/react";
import {
  AlertTriangle,
  CalendarClock,
  Check,
  Copy,
  Database,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useRotation, useUpdateRotation } from "@/hooks/useDutyData";
import { useToast } from "@/hooks/useToast";
import { formatDateLong, formatDateShort, isValidDateString, todayString } from "@/lib/dates";
import {
  DEFAULT_ROTATION,
  describeRotation,
  nextDutyDates,
  type RotationSettings,
} from "@/lib/rotation";
import { SUPABASE_SCHEMA_SQL } from "@/lib/schemaSql";
import {
  clearSupabaseConfig,
  getSupabaseConfig,
  hasEnvSupabaseConfig,
  normalizeSupabaseUrl,
  saveSupabaseConfig,
} from "@/lib/supabase";
import { localBackend } from "@/lib/localStore";
import { testSupabaseConnection, type ConnectionTestResult } from "@/lib/connection";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Admin access                                                        */
/* ------------------------------------------------------------------ */

function AdminAccessCard() {
  const { mode, isAdmin, ready, email, signIn, signOut, enterDemoAdmin } = useAdminAuth();
  const { toast } = useToast();

  const [emailInput, setEmailInput] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSignIn = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!emailInput.trim() || !password) {
      setError("Enter the admin email and password.");
      return;
    }
    setBusy(true);
    try {
      await signIn(emailInput, password);
      setPassword("");
      toast({ title: "Signed in", description: "Admin tools are now available." });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Check the details and try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut();
      toast({ title: "Signed out", description: "You are back to guest (view and request) access." });
    } catch (err) {
      toast({
        title: "Could not sign out",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-secondary text-secondary-foreground">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <div>
            <CardTitle>Admin access</CardTitle>
            <CardDescription>
              Guests can view the schedule and request leave. Admins can also edit personnel, approve or reject
              requests, and change the rotation.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-5">
        {isAdmin ? (
          <div className="grid gap-4">
            <div className="flex items-start gap-3 rounded-xl border border-teal-600/25 bg-teal-50/70 px-4 py-3 dark:border-teal-400/25 dark:bg-teal-400/10">
              <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-full bg-teal-600 text-white dark:bg-teal-400 dark:text-teal-950">
                <Check className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="font-semibold">
                  {mode === "demo" ? "Demo admin mode is on" : `Signed in as ${email ?? "admin"}`}
                </p>
                <p className="text-sm text-muted-foreground">
                  {mode === "demo"
                    ? "You can try every admin tool on this device. Changes stay in this browser only."
                    : "You have full admin rights: personnel, request reviews and rotation settings."}
                </p>
              </div>
            </div>
            <Button variant="outline" className="w-fit" onClick={() => void handleSignOut()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <LogOut aria-hidden />}
              {mode === "demo" ? "Leave demo admin mode" : "Sign out"}
            </Button>
          </div>
        ) : mode === "supabase" ? (
          <form onSubmit={handleSignIn} noValidate className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="admin-email">Admin email</Label>
              <Input
                id="admin-email"
                type="email"
                autoComplete="username"
                value={emailInput}
                placeholder="admin@example.com"
                onChange={(event) => setEmailInput(event.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="admin-password">Password</Label>
              <Input
                id="admin-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </div>
            {error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}
            <Button type="submit" className="w-fit" disabled={busy || !ready}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
              Sign in as admin
            </Button>
            <p className="text-sm text-muted-foreground">
              Use the admin account created in your Supabase project under Authentication → Users. Public
              sign-ups are not needed by this app.
            </p>
          </form>
        ) : (
          <div className="grid gap-4">
            <div className="flex items-start gap-3 rounded-xl border border-amber-300/70 bg-amber-50 px-4 py-3 text-sm dark:border-amber-400/25 dark:bg-amber-400/10">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700 dark:text-amber-300" aria-hidden />
              <p>
                No database is connected, so there is no real sign-in yet. Turn on demo admin to try editing
                personnel, reviewing requests and changing the rotation on this device. Connect Supabase to get
                proper email + password admin accounts.
              </p>
            </div>
            <Button className="w-fit" onClick={enterDemoAdmin}>
              <ShieldCheck aria-hidden />
              Enter demo admin mode
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Escape hatch for the guest view: clears the connection saved in this browser
 * (never environment-variable credentials) so a broken project can't lock the
 * app out.
 */
function ResetConnectionLink() {
  if (hasEnvSupabaseConfig()) return null;

  return (
    <p className="text-center text-xs text-muted-foreground">
      Can&apos;t sign in?{" "}
      <button
        type="button"
        className="font-medium text-foreground underline underline-offset-4 hover:no-underline"
        onClick={() => {
          clearSupabaseConfig();
          window.location.reload();
        }}
      >
        Reset the connection on this device
      </button>{" "}
      and set it up again.
    </p>
  );
}

/* ------------------------------------------------------------------ */
/* Rotation settings                                                   */
/* ------------------------------------------------------------------ */

function RotationCard() {
  const { data } = useRotation();
  const rotation = data ?? DEFAULT_ROTATION;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-secondary text-secondary-foreground">
            <CalendarClock className="size-5" aria-hidden />
          </span>
          <div>
            <CardTitle>Duty rotation</CardTitle>
            <CardDescription>
              The on/off pattern used to shade the calendar and count the duty days each request covers.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <RotationForm
          // Remount when the stored settings change so the fields stay in sync.
          key={`${rotation.anchor_date}-${rotation.on_days}-${rotation.off_days}`}
          initial={rotation}
        />
      </CardContent>
    </Card>
  );
}

function RotationForm({ initial }: { initial: RotationSettings }) {
  const { isAdmin, ready } = useAdminAuth();
  const updateRotation = useUpdateRotation();
  const { toast } = useToast();

  const [anchor, setAnchor] = useState(initial.anchor_date);
  const [onDays, setOnDays] = useState(String(initial.on_days));
  const [offDays, setOffDays] = useState(String(initial.off_days));
  const [error, setError] = useState<string | null>(null);

  const canEdit = ready && isAdmin;
  const candidate: RotationSettings = {
    anchor_date: anchor,
    on_days: Number(onDays),
    off_days: Number(offDays),
  };

  const valid =
    isValidDateString(anchor) &&
    Number.isInteger(candidate.on_days) &&
    candidate.on_days >= 1 &&
    candidate.on_days <= 14 &&
    Number.isInteger(candidate.off_days) &&
    candidate.off_days >= 1 &&
    candidate.off_days <= 28;

  const dirty =
    anchor !== initial.anchor_date ||
    candidate.on_days !== initial.on_days ||
    candidate.off_days !== initial.off_days;

  const preview = valid ? nextDutyDates(todayString(), 6, candidate) : [];

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!valid) {
      setError("Check the fields: pick an anchor date, 1–14 duty days and 1–28 off days.");
      return;
    }
    try {
      await updateRotation.mutateAsync(candidate);
      toast({
        title: "Rotation updated",
        description: `${describeRotation(candidate)} · first duty day ${formatDateLong(candidate.anchor_date)}`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the rotation. Please try again.");
    }
  };

  return (
    <form onSubmit={handleSave} noValidate className="grid gap-5">
      <div className="grid gap-4 sm:grid-cols-[1.3fr_1fr_1fr]">
        <div className="grid gap-2">
          <Label htmlFor="rotation-anchor">First duty day</Label>
          <Input
            id="rotation-anchor"
            type="date"
            value={anchor}
            disabled={!canEdit}
            aria-invalid={!isValidDateString(anchor)}
            onChange={(event) => setAnchor(event.target.value)}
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
            disabled={!canEdit}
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
            disabled={!canEdit}
            aria-invalid={!(candidate.off_days >= 1 && candidate.off_days <= 28)}
            onChange={(event) => setOffDays(event.target.value)}
          />
        </div>
      </div>

      <p className="text-sm text-muted-foreground">
        One "day" is 24 hours. The default is 1 duty day on, 2 days off — 24 hours on shift followed by 48
        hours off — with the first duty day on 2 January 2027.
      </p>

      <div className="rounded-xl border bg-muted/40 px-4 py-3 text-sm">
        {valid ? (
          <>
            <p className="font-medium">
              {describeRotation(candidate)} · {24 * (candidate.on_days + candidate.off_days)}-hour cycle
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
          <p className="flex items-start gap-2 text-amber-800 dark:text-amber-200">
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
        <Button type="submit" disabled={!canEdit || !dirty || updateRotation.isPending}>
          {updateRotation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <CalendarClock aria-hidden />}
          Save rotation
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!canEdit || updateRotation.isPending}
          onClick={() => {
            setAnchor(DEFAULT_ROTATION.anchor_date);
            setOnDays(String(DEFAULT_ROTATION.on_days));
            setOffDays(String(DEFAULT_ROTATION.off_days));
          }}
        >
          <RotateCcw aria-hidden />
          Reset to 24 / 48
        </Button>
        {!canEdit && (
          <span className="text-sm text-muted-foreground">Only admins can change the rotation.</span>
        )}
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------ */
/* Database connection                                                 */
/* ------------------------------------------------------------------ */

function ConnectionCard() {
  const config = getSupabaseConfig();
  const fromEnv = hasEnvSupabaseConfig();

  const [url, setUrl] = useState(config && !fromEnv ? config.url : "");
  const [anonKey, setAnonKey] = useState(config && !fromEnv ? config.anonKey : "");
  const [showKey, setShowKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"test" | "connect" | null>(null);
  const [probe, setProbe] = useState<ConnectionTestResult | null>(null);

  // Connection checks happen only when asked for (the "Check connection"
  // button) — nothing is probed automatically in the background.
  const health = useQuery({
    queryKey: ["dutyhub", "supabase-health", config?.url ?? "none"],
    queryFn: async () => {
      if (!config) throw new Error("No Supabase project is connected.");
      return testSupabaseConnection(config);
    },
    enabled: false,
    staleTime: 30_000,
    retry: false,
  });

  const savedHealth = health.data;
  const savedDown = Boolean(config) && (health.isError || (savedHealth && !savedHealth.ok));

  const handleConnect = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setProbe(null);

    const normalized = normalizeSupabaseUrl(url);
    if (!normalized) {
      setError("Enter a valid https:// Supabase Project URL, e.g. https://your-project-ref.supabase.co.");
      return;
    }
    if (anonKey.trim().length < 20) {
      setError("Paste the project's anon (public) key.");
      return;
    }

    setBusy("connect");
    const outcome = await testSupabaseConnection({ url: normalized, anonKey: anonKey.trim() });
    setProbe(outcome);
    setBusy(null);

    // Save only when the project answered and accepted the key. A missing
    // schema is fine here — the SQL on this page creates it.
    if (!outcome.ok) return;

    try {
      saveSupabaseConfig({ url: normalized, anonKey: anonKey.trim() });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the connection.");
    }
  };

  const handleTest = async () => {
    setError(null);
    setProbe(null);
    const normalized = normalizeSupabaseUrl(url);
    if (!normalized) {
      setError("Enter a valid https:// Supabase Project URL, e.g. https://your-project-ref.supabase.co.");
      return;
    }
    if (anonKey.trim().length < 20) {
      setError("Paste the project's anon (public) key.");
      return;
    }
    setBusy("test");
    const outcome = await testSupabaseConnection({ url: normalized, anonKey: anonKey.trim() });
    setProbe(outcome);
    setBusy(null);
  };

  /** Save the credentials without a successful test (e.g. while a paused project wakes up). */
  const handleSaveAnyway = () => {
    setError(null);
    const normalized = normalizeSupabaseUrl(url);
    if (!normalized) {
      setError("Enter a valid https:// Supabase Project URL, e.g. https://your-project-ref.supabase.co.");
      return;
    }
    if (anonKey.trim().length < 20) {
      setError("Paste the project's anon (public) key.");
      return;
    }
    try {
      saveSupabaseConfig({ url: normalized, anonKey: anonKey.trim() });
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the connection.");
    }
  };

  const handleDisconnect = () => {
    clearSupabaseConfig();
    window.location.reload();
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-xl bg-secondary text-secondary-foreground">
            <Database className="size-5" aria-hidden />
          </span>
          <div>
            <CardTitle>Database connection</CardTitle>
            <CardDescription>
              The roster and leave requests live in Supabase. Only the public "anon" key is used here — never a
              service-role key.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="grid gap-5">
        <div
          className={cn(
            "flex items-start gap-3 rounded-xl border px-4 py-3 text-sm",
            !config && "border-amber-300/70 bg-amber-50 dark:border-amber-400/25 dark:bg-amber-400/10",
            config && savedDown && "border-rose-300/80 bg-rose-50 dark:border-rose-400/30 dark:bg-rose-400/10",
            config && !savedDown && "border-teal-600/25 bg-teal-50/70 dark:border-teal-400/25 dark:bg-teal-400/10",
          )}
        >
          <span
            className={cn(
              "mt-1.5 size-2.5 shrink-0 rounded-full",
              !config && "bg-amber-500",
              config && savedDown && "bg-rose-500",
              config && !savedDown && "bg-teal-600 dark:bg-teal-400",
            )}
            aria-hidden
          />
          <div className="min-w-0">
            <p className="font-semibold">
              {!config
                ? "Demo mode — data stays in this browser"
                : savedDown
                  ? "Connected, but Supabase isn't answering"
                  : "Connected to Supabase"}
            </p>
            <p className="mt-0.5 break-all text-muted-foreground">
              {config
                ? fromEnv
                  ? "Credentials come from the build's environment (VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY)."
                  : config.url
                : "Connect a project below to share the roster and requests with your team."}
            </p>

            {config && (
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                {health.isFetching ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    Checking response time…
                  </span>
                ) : savedHealth ? (
                  <span aria-live="polite">{savedHealth.message}</span>
                ) : health.isError ? (
                  <span>Couldn't check the connection right now.</span>
                ) : null}
                <button
                  type="button"
                  onClick={() => void health.refetch()}
                  disabled={health.isFetching}
                  className="font-medium text-foreground underline underline-offset-4 hover:no-underline disabled:opacity-50"
                >
                  Check connection
                </button>
              </div>
            )}
          </div>
        </div>

        {fromEnv ? (
          <p className="text-sm text-muted-foreground">
            This build is connected to Supabase through the project's environment variables, so there is nothing
            to paste here. Change <code className="rounded bg-muted px-1">VITE_SUPABASE_URL</code> or{" "}
            <code className="rounded bg-muted px-1">VITE_SUPABASE_ANON_KEY</code> to point at a different project.
          </p>
        ) : (
          <form onSubmit={handleConnect} noValidate className="grid gap-4">
            <div className="grid gap-2">
              <Label htmlFor="supabase-url">Project URL</Label>
              <Input
                id="supabase-url"
                type="url"
                inputMode="url"
                autoComplete="off"
                spellCheck={false}
                placeholder="https://your-project-ref.supabase.co"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setProbe(null);
                  setError(null);
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="supabase-key">Anon (public) key</Label>
              <div className="relative">
                <Input
                  id="supabase-key"
                  type={showKey ? "text" : "password"}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="eyJhbGciOi…"
                  className="pr-11 font-mono text-xs"
                  value={anonKey}
                  onChange={(event) => {
                    setAnonKey(event.target.value);
                    setProbe(null);
                    setError(null);
                  }}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                  aria-label={showKey ? "Hide the anon key" : "Show the anon key"}
                  onClick={() => setShowKey((value) => !value)}
                >
                  {showKey ? <EyeOff /> : <Eye />}
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Supabase dashboard → Project Settings → API keys → "anon" / "public" key.
              </p>
            </div>

            {error && (
              <p role="alert" className="text-sm font-medium text-destructive">
                {error}
              </p>
            )}

            {probe && (
              <p
                role="status"
                aria-live="polite"
                className={cn(
                  "flex items-start gap-2 rounded-xl border px-4 py-3 text-sm",
                  probe.ok
                    ? probe.status === "ok"
                      ? "border-teal-600/25 bg-teal-50/70 dark:border-teal-400/25 dark:bg-teal-400/10"
                      : "border-amber-300/70 bg-amber-50 dark:border-amber-400/25 dark:bg-amber-400/10"
                    : "border-rose-300/80 bg-rose-50 dark:border-rose-400/30 dark:bg-rose-400/10",
                )}
              >
                {probe.ok ? (
                  <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
                ) : (
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                )}
                <span>{probe.message}</span>
              </p>
            )}

            {probe && !probe.ok && (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSaveAnyway}
                  disabled={busy !== null}
                >
                  Save anyway
                </Button>
                <span className="max-w-md text-xs text-muted-foreground">
                  Saves the URL and key and reloads. Use this when the project is paused or your network is slow —
                  the app will keep trying, and each page tells you if it still can't reach Supabase.
                </span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" className="w-fit" disabled={busy !== null}>
                {busy === "connect" ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
                {busy === "connect" ? "Checking connection…" : "Connect Supabase"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-fit"
                onClick={() => void handleTest()}
                disabled={busy !== null}
              >
                {busy === "test" ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />}
                Test connection
              </Button>
              {config && (
                <Button type="button" variant="ghost" className="w-fit" onClick={handleDisconnect}>
                  Disconnect
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              <span className="font-medium text-foreground">Test connection</span> asks the project for one small
              request and reports the response time (it waits up to 10 seconds).{" "}
              <span className="font-medium text-foreground">Connect Supabase</span> does the same check, saves the
              credentials and reloads the page. A project that has been idle for a while can take up to a minute to
              wake up on the first request.
            </p>
          </form>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Setup guide + schema                                                */
/* ------------------------------------------------------------------ */

function SetupCard({ defaultOpen = false }: { defaultOpen?: boolean }) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [open, setOpen] = useState(defaultOpen);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(SUPABASE_SCHEMA_SQL);
      setCopied(true);
      toast({ title: "SQL copied", description: "Paste it into the Supabase SQL Editor and run it." });
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      toast({
        title: "Copy failed",
        description: "Select the SQL below and copy it manually.",
        variant: "destructive",
      });
    }
  };

  const steps = [
    {
      title: "Create a Supabase project",
      body: "Sign in at supabase.com, create a project, and wait for the database to finish provisioning.",
    },
    {
      title: "Run the schema",
      body: "Open SQL Editor → New query, paste the SQL below and press Run. It creates the personnel, leave_requests and rotation_settings tables with row-level security.",
    },
    {
      title: "Create an admin account",
      body: "Authentication → Users → Add user, with an email and password. Then in Authentication → Sign In / Providers turn off \"Allow new users to sign up\" so only accounts you create can sign in.",
    },
    {
      title: "Connect this app",
      body: "Copy the Project URL and the anon (public) key from Project Settings → API keys into the connection card above, or set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the project's environment. The page reloads and the app switches from demo mode to Supabase.",
    },
  ];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-secondary text-secondary-foreground">
              <Database className="size-5" aria-hidden />
            </span>
            <div>
              <CardTitle>Supabase setup</CardTitle>
              <CardDescription>
                {defaultOpen
                  ? "Four steps, about five minutes. The app is usable in demo mode until then."
                  : "The four steps used to create and protect the database, kept for reference."}
              </CardDescription>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            aria-expanded={open}
            aria-controls="supabase-setup-body"
            onClick={() => setOpen((value) => !value)}
          >
            {open ? "Hide setup guide" : "Show setup guide"}
          </Button>
        </div>
      </CardHeader>
      {open && (
      <CardContent id="supabase-setup-body" className="grid gap-6">
        <ol className="grid gap-4">
          {steps.map((step, index) => (
            <li key={step.title} className="flex gap-3">
              <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
                {index + 1}
              </span>
              <div>
                <p className="font-semibold">{step.title}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>

        <div className="grid gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold">Schema SQL</p>
            <Button size="sm" variant="outline" onClick={() => void handleCopy()}>
              {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
              {copied ? "Copied" : "Copy SQL"}
            </Button>
          </div>
          <pre
            tabIndex={0}
            aria-label="Supabase schema SQL"
            className="max-h-80 overflow-auto rounded-xl border border-slate-800 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-200 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
          >
            <code>{SUPABASE_SCHEMA_SQL}</code>
          </pre>
        </div>
      </CardContent>
      )}
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Demo data                                                           */
/* ------------------------------------------------------------------ */

function DemoDataCard() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [confirming, setConfirming] = useState(false);

  const handleReset = () => {
    localBackend.resetDemoData();
    void queryClient.invalidateQueries();
    setConfirming(false);
    toast({
      title: "Demo data reset",
      description: "The sample roster and sample requests are back in this browser.",
    });
  };

  return (
    <Card className="border-dashed shadow-none">
      <CardHeader>
        <CardTitle className="text-base">Demo data</CardTitle>
        <CardDescription>
          You are in demo mode. Everything is stored in this browser's local storage — nothing leaves this
          device. Resetting restores the sample roster and requests.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button variant="outline" onClick={() => setConfirming(true)}>
          <RefreshCw aria-hidden />
          Reset demo data
        </Button>

        <AlertDialog open={confirming} onOpenChange={setConfirming}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Reset demo data?</AlertDialogTitle>
              <AlertDialogDescription>
                This replaces the demo roster, requests and rotation stored in this browser with the sample
                data.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              <AlertDialogAction onClick={handleReset}>Reset demo data</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const AdminPage = () => {
  useSeoMeta({
    title: "Admin & settings · Duty Leave Hub",
    description:
      "Admin sign in, rotation settings and Supabase connection for Duty Leave Hub.",
  });

  const { mode, isAdmin, ready } = useAdminAuth();

  /*
   * Until Supabase is connected, the setup tools stay reachable so the first
   * connection can be made. Once the app is connected, only a signed-in admin
   * sees the settings, connection details and setup guide — everyone else just
   * gets the sign-in card.
   */
  const showSettings = mode === "demo" || (ready && isAdmin);

  return (
    <div className="grid gap-8">
      <header>
        <p className="text-[11px] font-semibold tracking-[0.18em] text-teal-700 uppercase dark:text-teal-300">
          Admin
        </p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight sm:text-4xl">Admin &amp; settings</h1>
        <p className="mt-2 max-w-2xl text-muted-foreground">
          {showSettings
            ? "Sign in to edit personnel and review requests, tune the duty rotation, and manage the database connection."
            : "Sign in with your admin account to edit personnel, review leave requests and change the rotation."}
        </p>
      </header>

      {!showSettings && !ready ? (
        <div className="grid max-w-xl gap-4">
          <Skeleton className="h-56 rounded-xl" />
        </div>
      ) : !showSettings ? (
        <div className="grid max-w-xl gap-4">
          <AdminAccessCard />
          <ResetConnectionLink />
        </div>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2 lg:items-start">
            <div className="grid gap-6">
              <AdminAccessCard />
              <RotationCard />
            </div>
            <div className="grid gap-6">
              <ConnectionCard />
              {mode === "demo" && <DemoDataCard />}
            </div>
          </div>

          <SetupCard defaultOpen={mode === "demo"} />
        </>
      )}
    </div>
  );
};

export default AdminPage;
