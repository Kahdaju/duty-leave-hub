import { createContext } from "react";

export type AdminMode = "supabase" | "demo";

export interface AdminAuthValue {
  /** False while the initial session is still being restored. */
  ready: boolean;
  /** Whether the visitor currently has admin (edit) rights. */
  isAdmin: boolean;
  /** "supabase" when a database is connected, "demo" for browser-local mode. */
  mode: AdminMode;
  /** Email of the signed-in admin (Supabase mode only). */
  email: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** Demo mode only: flip admin rights on for this browser. */
  enterDemoAdmin: () => void;
}

export const AdminAuthContext = createContext<AdminAuthValue | undefined>(undefined);
