import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { AdminAuthContext, type AdminAuthValue, type AdminMode } from "@/contexts/adminAuth";
import { getSupabase } from "@/lib/supabase";

const DEMO_ADMIN_KEY = "dutyhub.demo-admin";

const AUTH_TIMEOUT_MS = 10_000;

/** Reject if a Supabase Auth call takes longer than AUTH_TIMEOUT_MS. */
function withAuthTimeout<T>(promise: Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("Supabase didn't answer within 10 seconds. Check your connection and try again.")),
      AUTH_TIMEOUT_MS,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        reject(error instanceof Error ? error : new Error("Sign-in failed. Please try again."));
      },
    );
  });
}

/**
 * Tracks admin rights.
 *
 * - Supabase mode: any signed-in Supabase Auth user is an admin. Public
 *   visitors (anon) can only read the schedule and submit requests.
 * - Demo mode (no database connected): a local switch grants admin rights so
 *   the whole app can be tried out on one device.
 */
export function AdminAuthProvider({ children }: { children: ReactNode }) {
  const supabase = useMemo(() => getSupabase(), []);
  const mode: AdminMode = supabase ? "supabase" : "demo";

  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(mode === "demo");
  const [demoAdmin, setDemoAdmin] = useState<boolean>(() => {
    try {
      return localStorage.getItem(DEMO_ADMIN_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!supabase) return;

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        setEmail(data.session?.user.email ?? null);
        setReady(true);
      })
      .catch(() => {
        if (active) setReady(true);
      });

    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      setEmail(session?.user.email ?? null);
      setReady(true);
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [supabase]);

  // Never let a stalled session restore keep the UI in limbo: after a short
  // grace period treat the visitor as a guest and let them carry on.
  useEffect(() => {
    if (ready) return;
    const timer = setTimeout(() => setReady(true), 4000);
    return () => clearTimeout(timer);
  }, [ready]);

  const signIn = useCallback(
    async (emailInput: string, password: string) => {
      if (!supabase) {
        setDemoAdmin(true);
        try {
          localStorage.setItem(DEMO_ADMIN_KEY, "1");
        } catch {
          /* storage unavailable — rights stay for this tab only */
        }
        return;
      }
      const { error } = await withAuthTimeout(
        supabase.auth.signInWithPassword({
          email: emailInput.trim(),
          password,
        }),
      );
      if (error) throw new Error(error.message);
    },
    [supabase],
  );

  const signOut = useCallback(async () => {
    if (!supabase) {
      setDemoAdmin(false);
      try {
        localStorage.removeItem(DEMO_ADMIN_KEY);
      } catch {
        /* ignore */
      }
      return;
    }
    const { error } = await withAuthTimeout(supabase.auth.signOut());
    if (error) throw new Error(error.message);
  }, [supabase]);

  const enterDemoAdmin = useCallback(() => {
    setDemoAdmin(true);
    try {
      localStorage.setItem(DEMO_ADMIN_KEY, "1");
    } catch {
      /* ignore */
    }
  }, []);

  const value: AdminAuthValue = useMemo(
    () => ({
      ready,
      isAdmin: mode === "demo" ? demoAdmin : email !== null,
      mode,
      email,
      signIn,
      signOut,
      enterDemoAdmin,
    }),
    [ready, mode, demoAdmin, email, signIn, signOut, enterDemoAdmin],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}
