import { useState, type FormEvent, type ReactNode } from "react";
import { Loader2, LogIn, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useToast } from "@/hooks/useToast";

function SignInForm({ onDone }: { onDone: () => void }) {
  const { signIn } = useAdminAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError("Enter your admin email and password.");
      return;
    }
    setBusy(true);
    try {
      await signIn(email, password);
      toast({ title: "Signed in", description: "Admin tools are now available." });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed. Check the details and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-5">
      <DialogHeader>
        <DialogTitle className="text-xl">Admin sign in</DialogTitle>
        <DialogDescription>
          Sign in with your admin account to manage personnel, review leave requests and change the rotation.
          Guests don&apos;t need an account to view the schedule or request leave.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <Label htmlFor="admin-email">Email</Label>
        <Input
          id="admin-email"
          type="email"
          autoComplete="username"
          autoFocus
          value={email}
          placeholder="admin@example.com"
          onChange={(event) => setEmail(event.target.value)}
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

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />}
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function DemoAdminPanel({ onDone }: { onDone: () => void }) {
  const { enterDemoAdmin } = useAdminAuth();
  const { toast } = useToast();

  return (
    <div className="grid gap-5">
      <DialogHeader>
        <DialogTitle className="text-xl">Admin sign in</DialogTitle>
        <DialogDescription>
          No database is configured for this build, so the app is running in local demo mode. Turn on demo admin
          to try the admin tools on this device — nothing leaves this browser.
        </DialogDescription>
      </DialogHeader>
      <Button
        className="w-fit"
        onClick={() => {
          enterDemoAdmin();
          toast({
            title: "Demo admin mode is on",
            description: "Admin tools are available in this browser only.",
          });
          onDone();
        }}
      >
        <ShieldCheck aria-hidden />
        Enter demo admin mode
      </Button>
    </div>
  );
}

export function AdminSignInDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { mode } = useAdminAuth();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {mode === "demo" ? (
          <DemoAdminPanel onDone={() => onOpenChange(false)} />
        ) : (
          <SignInForm onDone={() => onOpenChange(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}

export interface AdminSignInButtonProps {
  children?: ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  className?: string;
}

/** Opens the admin sign-in dialog. */
export function AdminSignInButton({
  children,
  variant = "default",
  size = "default",
  className,
}: AdminSignInButtonProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button variant={variant} size={size} className={className} onClick={() => setOpen(true)}>
        <ShieldCheck aria-hidden />
        {children ?? "Admin sign in"}
      </Button>
      <AdminSignInDialog open={open} onOpenChange={setOpen} />
    </>
  );
}

export default AdminSignInDialog;
