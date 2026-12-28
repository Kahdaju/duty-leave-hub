import { useContext } from "react";
import { AdminAuthContext, type AdminAuthValue } from "@/contexts/adminAuth";

/** Access admin status and sign-in actions. */
export function useAdminAuth(): AdminAuthValue {
  const context = useContext(AdminAuthContext);
  if (context === undefined) {
    throw new Error("useAdminAuth must be used within an AdminAuthProvider");
  }
  return context;
}
