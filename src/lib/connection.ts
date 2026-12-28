/**
 * Connection diagnostics for Supabase.
 *
 * `testSupabaseConnection` makes one small request to the project's REST API
 * and reports what happened — reachable or not, whether the key is accepted,
 * whether the schema has been installed, and how long the round trip took.
 */
import { REQUEST_TIMEOUT_MS } from "./api";
import type { SupabaseConfig } from "./supabase";

export type ConnectionStatus = "ok" | "schema-missing" | "bad-key" | "unreachable" | "error";

export interface ConnectionTestResult {
  status: ConnectionStatus;
  /** True when the project answered and accepted the key (the schema may still be missing). */
  ok: boolean;
  /** Round-trip time in milliseconds. */
  latencyMs: number;
  message: string;
}

interface PostgrestErrorBody {
  code?: string;
  message?: string;
}

export async function testSupabaseConnection(config: SupabaseConfig): Promise<ConnectionTestResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const startedAt = performance.now();
  const url = `${config.url}/rest/v1/rotation_settings?select=id&limit=1`;

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        apikey: config.anonKey,
        Authorization: `Bearer ${config.anonKey}`,
        Accept: "application/json",
      },
      signal: controller.signal,
      cache: "no-store",
    });
    const latencyMs = Math.round(performance.now() - startedAt);

    let body: PostgrestErrorBody = {};
    try {
      body = (await response.json()) as PostgrestErrorBody;
    } catch {
      /* not JSON (e.g. a gateway error page) */
    }

    if (response.ok) {
      return {
        status: "ok",
        ok: true,
        latencyMs,
        message: `Reachable in ${latencyMs} ms — key accepted and tables found.`,
      };
    }

    if (body.code === "42P01" || response.status === 404) {
      return {
        status: "schema-missing",
        ok: true,
        latencyMs,
        message: `Reached the project in ${latencyMs} ms, but the tables aren't there yet. Run the schema SQL (step 2 below), then test again.`,
      };
    }

    if (
      response.status === 401 ||
      response.status === 403 ||
      body.code === "PGRST301" ||
      /invalid api key|jwt|unauthorized/i.test(body.message ?? "")
    ) {
      return {
        status: "bad-key",
        ok: false,
        latencyMs,
        message:
          "The project was reached, but the anon key was rejected. Copy the anon (public) key again from Project Settings → API keys.",
      };
    }

    return {
      status: "error",
      ok: false,
      latencyMs,
      message: `Supabase answered with HTTP ${response.status}${body.message ? `: ${body.message}` : "."}`,
    };
  } catch {
    const latencyMs = Math.round(performance.now() - startedAt);
    if (controller.signal.aborted) {
      return {
        status: "unreachable",
        ok: false,
        latencyMs,
        message: `No answer within ${Math.round(REQUEST_TIMEOUT_MS / 1000)} seconds. The Project URL may be wrong, your network may be slow to reach *.supabase.co, or a paused free project is still waking up (that can take up to a minute). Try again in a moment.`,
      };
    }
    return {
      status: "unreachable",
      ok: false,
      latencyMs,
      message:
        "Couldn't reach that Supabase project. Check the Project URL (it looks like https://your-project-ref.supabase.co) and your internet connection.",
    };
  } finally {
    clearTimeout(timer);
  }
}
