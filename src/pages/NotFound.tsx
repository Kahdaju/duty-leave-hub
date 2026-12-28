import { useSeoMeta } from "@unhead/react";
import { Link } from "react-router-dom";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";

const NotFound = () => {
  useSeoMeta({
    title: "404 — Page not found · Duty Leave Hub",
    description: "The page you are looking for could not be found. Head back to the duty schedule.",
  });

  return (
    <div className="flex min-h-screen items-center justify-center px-6 py-16">
      <div className="grid max-w-md justify-items-center gap-4 text-center">
        <span className="grid size-14 place-items-center rounded-2xl bg-secondary text-secondary-foreground">
          <Compass className="size-7" aria-hidden />
        </span>
        <p className="text-[11px] font-semibold tracking-[0.18em] text-teal-700 uppercase dark:text-teal-300">
          404 · Off duty
        </p>
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">This page isn't on the roster</h1>
        <p className="text-muted-foreground">
          The page you're looking for doesn't exist or has moved. The duty calendar is where the action is.
        </p>
        <Button asChild size="lg" className="mt-2">
          <Link to="/">Back to the schedule</Link>
        </Button>
        <p className="mt-6 text-xs text-muted-foreground">
          <a
            href="https://shakespeare.diy"
            target="_blank"
            rel="noopener noreferrer"
            className="underline-offset-4 hover:text-foreground hover:underline"
          >
            Vibed with Shakespeare
          </a>
        </p>
      </div>
    </div>
  );
};

export default NotFound;
