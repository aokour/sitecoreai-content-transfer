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
import { Checkbox } from "@/components/ui/checkbox";
import { AlertTriangle } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { RouteTimeline } from "./route-timeline";

interface WriteConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  /** e.g. "Write to QA?" / "Restore into QA?" */
  title: string;
  /** Where content is read from and written to, drawn as a route. */
  route: { fromLabel?: string; fromName: string; toName: string };
  /** One short sentence: how much is written and that it can't be undone. */
  description: ReactNode;
  /** Paths set to Override Tree. Non-empty means an acknowledgement is required. */
  destructivePaths: string[];
  /** What Override Tree deletes, ending in "under:" (the paths follow). */
  destructiveExplanation: ReactNode;
  confirmLabel: string;
}

/**
 * Last stop before a run writes into a destination, shared by transfer and
 * restore. Override Tree additionally requires an explicit acknowledgement,
 * kept calm on purpose: one icon, a plain checkbox, no red surfaces. Without
 * destructive paths the confirm button takes focus, so an expert can press
 * Enter straight through.
 */
export function WriteConfirmDialog({
  open,
  onOpenChange,
  onConfirm,
  title,
  route,
  description,
  destructivePaths,
  destructiveExplanation,
  confirmLabel,
}: WriteConfirmDialogProps) {
  const [acknowledged, setAcknowledged] = useState(false);
  const confirmRef = useRef<HTMLButtonElement>(null);
  const checkboxRef = useRef<HTMLButtonElement>(null);
  const hasDestructive = destructivePaths.length > 0;

  // Every opening asks afresh; an earlier acknowledgement never carries over.
  function handleOpenChange(next: boolean) {
    if (!next) setAcknowledged(false);
    onOpenChange(next);
  }
  function handleConfirm() {
    setAcknowledged(false);
    onConfirm();
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent
        className="sm:max-w-lg"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (hasDestructive ? checkboxRef : confirmRef).current?.focus();
        }}
      >
        <AlertDialogHeader>
          <AlertDialogTitle className="pb-2">{title}</AlertDialogTitle>
        </AlertDialogHeader>

        <div className="rounded-md border bg-muted/30 px-4 py-3">
          <RouteTimeline
            size="md"
            fromLabel={route.fromLabel}
            fromName={route.fromName}
            toName={route.toName}
          />
        </div>

        <AlertDialogDescription className="text-sm text-muted-foreground">
          {description}
        </AlertDialogDescription>

        {hasDestructive && (
          <div className="space-y-3 rounded-md border p-3 text-sm">
            <p className="flex items-start gap-2 text-muted-foreground">
              <AlertTriangle className="size-4 shrink-0 mt-0.5 text-danger-fg" />
              <span>{destructiveExplanation}</span>
            </p>
            <ul className="space-y-0.5 pl-6">
              {destructivePaths.map((path) => (
                <li key={path}>
                  <code className="font-mono text-xs break-all">{path}</code>
                </li>
              ))}
            </ul>
            <label className="flex items-start gap-2 cursor-pointer pl-6">
              <Checkbox
                ref={checkboxRef}
                checked={acknowledged}
                onCheckedChange={(v) => setAcknowledged(v === true)}
                className="mt-0.5"
              />
              <span>I understand these items may be deleted.</span>
            </label>
          </div>
        )}

        <AlertDialogFooter className="pt-2">
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            ref={confirmRef}
            colorScheme="primary"
            disabled={hasDestructive && !acknowledged}
            onClick={handleConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
