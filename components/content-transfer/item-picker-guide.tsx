"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useFirstRunTip } from "@/hooks/use-first-run-tip";
import { Lightbulb } from "lucide-react";
import { Kbd } from "@/components/ui/kbd";

/**
 * How to use the item tree, in a modal behind the legend's Tips button. It
 * never opens by itself; until it has been read (or an item has been added)
 * the button's label points new users to it.
 */
export function ItemPickerGuide({ mode }: { mode: "transfer" | "backup" }) {
  const [seen, setSeen] = useFirstRunTip("item-picker");
  const isBackup = mode === "backup";
  const addLabel = isBackup ? "Add to Backup" : "Add to Transfer";

  const steps = [
    {
      title: "Open a folder",
      detail: "Click the arrow beside an item in the source tree.",
    },
    // A backup has no destination, so there is nothing to compare with.
    ...(isBackup
      ? []
      : [
          {
            title: "Compare an item (optional)",
            detail:
              "Select it, then open Field Comparison below the trees to see which fields differ.",
          },
        ]),
    {
      title: isBackup ? "Add what you want to keep" : "Add what you want to copy",
      detail: `Point at a row and choose ${addLabel}. On an open folder, Add all children takes everything directly inside it, and you can then exclude any you don't need.`,
    },
    {
      title: isBackup
        ? "Set the scope and restore behaviour"
        : "Set the scope and merge strategy",
      detail: isBackup
        ? "Choose whether descendants are included, and what a restore does with items that already exist. You can change both under Items to Back Up."
        : "Choose whether descendants are included, and what happens to items that already exist in the destination. You can change both under Selected Items.",
    },
  ];

  return (
    <Dialog onOpenChange={(open) => !open && setSeen(true)}>
      <DialogTrigger asChild>
        <Button type="button" variant="ghost" size="xs">
          <Lightbulb />
          {seen ? "Tips" : "New here? See tips"}
        </Button>
      </DialogTrigger>
      <DialogContent
        size="lg"
        className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <DialogHeader className="pr-10 text-left">
          <DialogTitle>
            {isBackup ? "Choosing what to back up" : "Choosing what to transfer"}
          </DialogTitle>
          <DialogDescription>
            {isBackup
              ? "Nothing is packaged until you create the backup on the Review step."
              : "Nothing is written to the destination until you confirm on the Review step."}
          </DialogDescription>
        </DialogHeader>
        <ol className="mt-2 space-y-4">
          {steps.map((step, i) => (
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
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t pt-4 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Keyboard</span>
          <span className="inline-flex items-center gap-1">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> move
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>→</Kbd> expand
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>Enter</Kbd> {isBackup ? "select" : "preview"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Kbd>A</Kbd> add
          </span>
        </p>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button">Got it</Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
