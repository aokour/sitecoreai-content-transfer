"use client";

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
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Asks the browser to confirm before the tab is closed or reloaded while
 * `active`. Browsers show their own generic wording; the custom text is
 * ignored, but the prompt itself is what keeps a run from being cut off.
 */
export function useBeforeUnloadGuard(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      // Legacy browsers still need returnValue set.
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [active]);
}

interface DashboardLinkProps {
  /** A run is in flight: leaving would abandon it, so the link is locked. */
  isRunning: boolean;
  /** The user has set something up that leaving would throw away. */
  hasUnsavedSetup: boolean;
  /** "transfer" | "backup" | "restore", used in the copy. */
  runNoun: string;
  /**
   * "link": the small sidebar link at the top.
   * "back-button": the full-width sidebar Back button, used on a wizard's
   * first step where there is no previous step to go back to.
   */
  variant?: "link" | "back-button";
}

/**
 * The way back to the Dashboard. Locked while a run is in flight (navigating
 * away would leave it running unseen, with no way back to it), and confirms
 * before discarding a half-built setup.
 */
export function DashboardLink({
  isRunning,
  hasUnsavedSetup,
  runNoun,
  variant = "link",
}: DashboardLinkProps) {
  const router = useRouter();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const isBackButton = variant === "back-button";

  const buttonProps = isBackButton
    ? // Below 2xl the wizard's controls are compact and the Dashboard link is
      // right beside this one, so only the link is shown.
      ({ variant: "outline", className: "hidden w-full 2xl:inline-flex" } as const)
    : ({ variant: "ghost", size: "sm", className: "w-fit -ml-2" } as const);
  const content = (
    <>
      <ArrowLeft className="size-4 mr-2" />
      {isBackButton ? "Back to Dashboard" : "Dashboard"}
    </>
  );

  if (isRunning) {
    return (
      <div className="space-y-1">
        <Button {...buttonProps} disabled aria-describedby="dashboard-link-locked">
          {content}
        </Button>
        <p
          id="dashboard-link-locked"
          className="text-xs text-muted-foreground leading-snug"
        >
          Available when the {runNoun} finishes.
        </p>
      </div>
    );
  }

  if (hasUnsavedSetup) {
    return (
      <>
        <Button {...buttonProps} onClick={() => setConfirmOpen(true)}>
          {content}
        </Button>
        <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="pb-2">
                Discard this {runNoun}?
              </AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-muted-foreground">
                The choices you&apos;ve made aren&apos;t saved anywhere. Going
                back to the Dashboard clears them.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="pt-2">
              <AlertDialogCancel>Keep editing</AlertDialogCancel>
              <AlertDialogAction onClick={() => router.push("/")}>
                Discard and leave
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </>
    );
  }

  return (
    <Button {...buttonProps} asChild>
      <Link href="/" prefetch={false}>
        {content}
      </Link>
    </Button>
  );
}
