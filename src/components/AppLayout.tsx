import { Link, NavLink, Outlet } from "react-router-dom";
import { CalendarDays, ClipboardList, Moon, ShieldCheck, Sun, Users } from "lucide-react";
import { useTheme } from "@/hooks/useTheme";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { useRotation } from "@/hooks/useDutyData";
import { DEFAULT_ROTATION, describeRotation } from "@/lib/rotation";
import { formatDateDayMonthYear } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const NAV_LINKS = [
  { to: "/", label: "Schedule", icon: CalendarDays, end: true },
  { to: "/requests", label: "Requests", icon: ClipboardList, end: false },
  { to: "/personnel", label: "Personnel", icon: Users, end: false },
];

function navLinkClass({ isActive }: { isActive: boolean }) {
  return cn(
    "flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/60",
    isActive
      ? "bg-accent text-accent-foreground"
      : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
  );
}

function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
      title={isDark ? "Switch to light theme" : "Switch to dark theme"}
      onClick={() => setTheme(isDark ? "light" : "dark")}
    >
      {isDark ? <Sun /> : <Moon />}
    </Button>
  );
}

export function AppLayout() {
  const { mode, isAdmin, ready } = useAdminAuth();
  const { data: rotation } = useRotation();
  const activeRotation = rotation ?? DEFAULT_ROTATION;

  return (
    <div className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:text-primary-foreground"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur supports-[backdrop-filter]:bg-background/70">
        <div className="container flex h-16 items-center gap-3">
          <Link
            to="/"
            className="flex items-center gap-2.5 rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
            aria-label="Duty Leave Hub — home"
          >
            <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-teal-500 to-sky-800 text-white shadow-sm shadow-teal-900/20">
              <ShieldCheck className="size-5" aria-hidden />
            </span>
            <span className="flex flex-col leading-tight">
              <span className="text-[15px] font-semibold tracking-tight">Duty Leave Hub</span>
              <span className="text-[10.5px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
                {describeRotation(activeRotation)}
              </span>
            </span>
          </Link>

          <nav className="ml-4 hidden items-center gap-1 md:flex" aria-label="Main">
            {NAV_LINKS.map(({ to, label, icon: Icon, end }) => (
              <NavLink key={to} to={to} end={end} className={navLinkClass}>
                <Icon className="size-4" aria-hidden />
                {label}
              </NavLink>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1.5">
            <ThemeToggle />
            <Button
              asChild
              variant="outline"
              size="sm"
              className={cn(
                "gap-2",
                ready && isAdmin && "border-teal-600/30 bg-teal-50 text-teal-900 hover:bg-teal-100 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/20",
              )}
            >
              <Link to="/admin" aria-label="Admin settings">
                <ShieldCheck className="size-4" aria-hidden />
                <span className="hidden sm:inline">{ready && isAdmin ? "Admin" : "Admin sign in"}</span>
                <span className="sm:hidden">Admin</span>
              </Link>
            </Button>
          </div>
        </div>

        <nav className="container flex gap-1 overflow-x-auto pb-2 md:hidden" aria-label="Main mobile">
          {NAV_LINKS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={navLinkClass}>
              <Icon className="size-4" aria-hidden />
              {label}
            </NavLink>
          ))}
          <NavLink to="/admin" end className={navLinkClass}>
            <ShieldCheck className="size-4" aria-hidden />
            Admin
          </NavLink>
        </nav>
      </header>

      {mode === "demo" && (
        <div className="border-b border-amber-300/70 bg-amber-50 text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-amber-100">
          <div className="container flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2 text-[13px]">
            <p>
              <span className="font-semibold">Demo mode.</span> Data is stored only in this browser. Connect a
              Supabase project to share it with your team.
            </p>
            <Link to="/admin" className="font-semibold underline underline-offset-4 hover:no-underline">
              Connect Supabase
            </Link>
          </div>
        </div>
      )}

      <main id="main" className="container flex-1 py-8 md:py-10">
        <Outlet />
      </main>

      <footer className="mt-10 border-t py-8">
        <div className="container flex flex-col items-center justify-between gap-3 text-sm text-muted-foreground sm:flex-row">
          <p className="text-center sm:text-left">
            <span className="font-medium text-foreground">Duty Leave Hub</span> · {describeRotation(activeRotation)} ·
            rotation starts {formatDateDayMonthYear(activeRotation.anchor_date)}
          </p>
          <div className="flex items-center gap-5">
            <Link to="/personnel" className="underline-offset-4 hover:text-foreground hover:underline">
              Personnel
            </Link>
            <a
              href="https://shakespeare.diy"
              target="_blank"
              rel="noopener noreferrer"
              className="underline-offset-4 hover:text-foreground hover:underline"
            >
              Vibed with Shakespeare
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default AppLayout;
