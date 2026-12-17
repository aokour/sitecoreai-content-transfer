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
import { useState, type ReactNode } from "react";

interface CancelRunButtonProps {
  /** "transfer" | "backup" | "restore" */
  runNoun: string;
  onCancel: () => void;
  /**
   * What cancelling leaves behind, shown in a confirmation. Omit to cancel
   * straight away (a backup only reads, so there is nothing to protect).
   */
  confirmDescription?: ReactNode;
}

/**
 * The sidebar "Cancel {run}" action, shared by the three wizards. Callers
 * render it only while cancelling is still safe; once it isn't, the button
 * disappears and the progress card explains why.
 */
export function CancelRunButton({
  runNoun,
  onCancel,
  confirmDescription,
}: CancelRunButtonProps) {
  const [open, setOpen] = useState(false);
  const label = `Cancel ${runNoun}`;

  if (!confirmDescription) {
    return (
      <Button variant="outline" className="w-full" onClick={onCancel}>
        {label}
      </Button>
    );
  }

  return (
    <>
      <Button variant="outline" className="w-full" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="pb-2">Cancel this {runNoun}?</AlertDialogTitle>
            <AlertDialogDescription className="text-sm text-muted-foreground">
              {confirmDescription}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="pt-2">
            <AlertDialogCancel>Keep going</AlertDialogCancel>
            <AlertDialogAction
              colorScheme="primary"
              onClick={() => {
                // If the run became non-cancellable while the dialog was open,
                // the hook refuses the request and the card says why.
                onCancel();
              }}
            >
              {label}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
