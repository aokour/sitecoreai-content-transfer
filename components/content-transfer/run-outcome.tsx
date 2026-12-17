"use client";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { TransferPhase } from "@/lib/content-transfer";
import { MAX_POLL_ATTEMPTS, POLL_INTERVAL_MS } from "@/lib/content-transfer-primitives";
import { describeRunError } from "@/lib/run-errors";
import { Check, ChevronRight, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";

const WATCH_MINUTES = (MAX_POLL_ATTEMPTS * POLL_INTERVAL_MS) / 60000;

function TechnicalDetails({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Collapsible>
      <CollapsibleTrigger className="group flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
        <ChevronRight className="size-3.5 transition-transform group-data-[state=open]:rotate-90" />
        Technical details
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2 space-y-2">
        <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-md border bg-muted/40 p-2.5 font-mono text-xs text-foreground">
          {text}
        </pre>
        <Button
          variant="outline"
          size="xs"
          onClick={async () => {
            await navigator.clipboard?.writeText(text);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? (
            <Check className="size-3 mr-1" />
          ) : (
            <Copy className="size-3 mr-1" />
          )}
          {copied ? "Copied" : "Copy details"}
        </Button>
      </CollapsibleContent>
    </Collapsible>
  );
}

interface RunOutcomeProps {
  phase: TransferPhase;
  /** "transfer" | "backup" | "restore" */
  runNoun: string;
  /** Omitted for backups, which never write to an environment. */
  destinationName?: string;
  error: string | null;
  /** Whether any package reached the destination's importer before the end. */
  importStarted?: boolean;
  unconfirmedCount?: number;
  /** What a successful run produced, shown on "completed". */
  completedSummary?: ReactNode;
  /** Next-step buttons for this outcome. */
  actions?: ReactNode;
}

/**
 * How a run ended: completed (with a summary), failed, cancelled, or handed
 * off but unconfirmed. Each says what it means for the
 * destination, so a run never ends in an ambiguous state.
 */
export function RunOutcome({
  phase,
  runNoun,
  destinationName,
  error,
  importStarted = false,
  unconfirmedCount = 0,
  completedSummary,
  actions,
}: RunOutcomeProps) {
  if (phase === "completed" && completedSummary) {
    return (
      <Alert variant="success" role="status">
        <AlertDescription className="space-y-2">
          {completedSummary}
          {actions && <div className="flex flex-wrap gap-2 pt-1">{actions}</div>}
        </AlertDescription>
      </Alert>
    );
  }

  if (phase === "failed") {
    const described = describeRunError(error ?? "");
    return (
      <Alert variant="danger" role="alert">
        <AlertTitle>The {runNoun} failed</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>{described.summary}</p>
          {destinationName && (
            <p className="font-medium">
              {importStarted
                ? `Part of this ${runNoun} may already have been imported into ${destinationName}. Check the affected paths there before running it again.`
                : `Nothing was imported into ${destinationName}.`}
            </p>
          )}
          {described.technical && <TechnicalDetails text={described.technical} />}
          {actions && <div className="flex flex-wrap gap-2 pt-1">{actions}</div>}
        </AlertDescription>
      </Alert>
    );
  }

  if (phase === "unconfirmed") {
    return (
      <Alert variant="warning" role="status">
        <AlertTitle>Still importing in {destinationName ?? "the destination"}</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>
            Everything was handed to {destinationName ?? "the destination"}, but{" "}
            {unconfirmedCount === 1
              ? "one package hadn't"
              : `${unconfirmedCount} packages hadn't`}{" "}
            finished importing when this app stopped checking after{" "}
            {WATCH_MINUTES} minutes. Large imports often take longer, and the
            import carries on without this app.
          </p>
          {actions && <div className="flex flex-wrap gap-2 pt-1">{actions}</div>}
        </AlertDescription>
      </Alert>
    );
  }

  if (phase === "cancelled") {
    return (
      <Alert role="status">
        <AlertTitle>The {runNoun} was cancelled</AlertTitle>
        <AlertDescription className="space-y-3">
          <p>
            {destinationName
              ? `It stopped before anything was imported, so ${destinationName} is unchanged.`
              : "It stopped before the archive was finished, so no usable backup was saved. If a file appeared in your save location, it's incomplete and can be deleted."}
          </p>
          {actions && <div className="flex flex-wrap gap-2 pt-1">{actions}</div>}
        </AlertDescription>
      </Alert>
    );
  }

  return null;
}
