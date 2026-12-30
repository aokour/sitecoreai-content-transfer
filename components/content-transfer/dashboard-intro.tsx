"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { Check, CloudOff, File } from "lucide-react";
import type { ReactNode } from "react";

const STEPS: { title: string; detail: string }[] = [
  {
    title: "Pick a source and a destination",
    detail: "Content is copied from the source, which isn't changed.",
  },
  {
    title: "Compare, then choose items",
    detail: "Both content trees sit side by side, so differences are visible.",
  },
  {
    title: "Review what will change",
    detail: "See the effect on the destination for each path you chose.",
  },
  {
    title: "Confirm to start",
    detail: "Nothing is written to the destination until you do.",
  },
];

/** One static row, drawn like a row in the real item tree. */
function ExampleRow({
  name,
  missing,
  modified,
  added,
}: {
  name: string;
  missing?: boolean;
  modified?: boolean;
  added?: boolean;
}) {
  return (
    <div
      className={cn(
        "flex h-7 items-center gap-1.5 rounded-md px-2 text-sm",
        modified && "bg-amber-50 dark:bg-amber-900/10",
        missing && "italic text-muted-foreground",
      )}
    >
      {missing ? (
        <CloudOff className="size-3.5 shrink-0" />
      ) : (
        <File className="size-3.5 shrink-0 text-muted-foreground" />
      )}
      <span className="flex-1 truncate">{name}</span>
      {added && <Check className="size-3.5 shrink-0 text-primary" />}
      {modified && (
        <span className="size-2 shrink-0 rounded-full bg-amber-400 dark:bg-amber-500" />
      )}
    </div>
  );
}

function KeyEntry({ mark, children }: { mark: ReactNode; children: ReactNode }) {
  return (
    <li className="flex items-center gap-1.5">
      {mark}
      {children}
    </li>
  );
}

/**
 * First-run overview on the Dashboard: the four steps of a transfer beside a
 * small example of the comparison tree, the part of the app that is hardest
 * to guess from the Dashboard alone. Never opens by itself: it answers the
 * "How it works" button the first time, and the feature guide links back to it.
 */
export function DashboardIntro({
  open,
  onClose,
  onOpenGuide,
  onCloseAutoFocus,
}: {
  open: boolean;
  onClose: () => void;
  /** Swap this overview for the full feature guide. */
  onOpenGuide: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent
        size="xl"
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <DialogHeader className="pr-10 text-left">
          <DialogTitle>Your first transfer, step by step</DialogTitle>
          <DialogDescription>
            Backup and restore follow the same pattern, with a .zip file in
            place of one environment.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 grid gap-6 md:grid-cols-2 md:gap-8">
          <ol className="space-y-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="flex gap-3">
                <span
                  aria-hidden
                  className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-bg text-xs font-semibold tabular-nums text-primary-fg"
                >
                  {i + 1}
                </span>
                <div className="text-sm">
                  <p className="font-medium leading-6">{step.title}</p>
                  <p className="text-muted-foreground">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>

          <figure className="min-w-0">
            <div aria-hidden className="overflow-hidden rounded-lg border">
              <div className="grid grid-cols-2 divide-x border-b bg-muted/30 text-xs font-medium">
                <span className="px-3 py-2">Source</span>
                <span className="px-3 py-2">Destination</span>
              </div>
              <div className="grid grid-cols-2 divide-x">
                <div className="min-w-0 p-1.5">
                  <ExampleRow name="Home" />
                  <ExampleRow name="About us" modified added />
                  <ExampleRow name="Spring event" added />
                </div>
                <div className="min-w-0 p-1.5">
                  <ExampleRow name="Home" />
                  <ExampleRow name="About us" modified />
                  <ExampleRow name="Spring event" missing />
                </div>
              </div>
            </div>
            <figcaption className="mt-3 text-xs text-muted-foreground">
              <p>
                Example of the comparison you&apos;ll choose items from. The marks
                mean:
              </p>
              <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
                <KeyEntry
                  mark={
                    <span className="size-2 rounded-full bg-amber-400 dark:bg-amber-500" />
                  }
                >
                  Differs between the two
                </KeyEntry>
                <KeyEntry mark={<CloudOff className="size-3.5" />}>
                  Not in this environment
                </KeyEntry>
                <KeyEntry mark={<Check className="size-3.5 text-primary" />}>
                  Added to your transfer
                </KeyEntry>
              </ul>
            </figcaption>
          </figure>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={onOpenGuide}>
            See all features
          </Button>
          <Button type="button" onClick={onClose}>
            Got it
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
