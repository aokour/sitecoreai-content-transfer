"use client";

import { Progress } from "@/components/ui/progress";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Spinner } from "@/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { ChunkSetMetadata, TransferPhase } from "@/lib/content-transfer";
import { TRANSFER_PHASE_LABELS, isActivePhase } from "@/lib/content-transfer";
import { Ban, CheckCircle2, ChevronRight, Clock, XCircle } from "lucide-react";

export interface ProgressStep {
  key: TransferPhase;
  label: string;
}

/** The phases a source → destination transfer moves through, in order. */
const TRANSFER_STEPS: ProgressStep[] = [
  { key: "creating", label: "Create" },
  { key: "preparing", label: "Package" },
  { key: "transferring", label: "Transfer" },
  { key: "importing", label: "Import" },
];

interface TransferProgressProps {
  phase: TransferPhase;
  progress: number;
  /** Overrides the step breakdown so backup and restore can show their own
   *  phases. Defaults to the transfer sequence. */
  steps?: ProgressStep[];
  /** Extra detail rendered under the status header, e.g. the current chunk. */
  detail?: string | null;
  /** For a failed run: the phase it was in when it stopped. Earlier steps
   *  show as done and that step as where it stopped. */
  stoppedAt?: TransferPhase | null;
}

export function TransferProgressDisplay({
  phase,
  progress,
  steps = TRANSFER_STEPS,
  detail,
  stoppedAt,
}: TransferProgressProps) {
  const isActive = isActivePhase(phase);

  return (
    <div className="space-y-6">
      {/* Status header */}
      <div className="flex items-center gap-3">
        {isActive && <Spinner className="size-5 text-primary" />}
        {phase === "completed" && (
          <CheckCircle2 className="size-5 text-success-fg" />
        )}
        {phase === "failed" && (
          <XCircle className="size-5 text-danger-fg" />
        )}
        {phase === "unconfirmed" && (
          <Clock className="size-5 text-warning-fg" />
        )}
        {phase === "cancelled" && (
          <Ban className="size-5 text-muted-foreground" />
        )}
        <div className="space-y-1 flex-1">
          <p className="font-medium">{TRANSFER_PHASE_LABELS[phase]}</p>
          {detail && (
            <p className="text-xs text-muted-foreground">{detail}</p>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {phase !== "idle" && phase !== "cancelled" && (
        <div className="space-y-1.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Progress</span>
            <span>{progress}%</span>
          </div>
          <Progress value={progress} className="h-2" />
        </div>
      )}

      {/* Phase steps breakdown */}
      <div
        className="grid grid-cols-2 gap-3"
        style={{
          gridTemplateColumns: `repeat(${Math.min(steps.length, 4)}, minmax(0, 1fr))`,
        }}
      >
        {steps.map((step) => {
          // Terminal phases sit past every step, so a completed or failed run
          // resolves each box against the sequence it actually ran.
          // An unconfirmed run is still importing server-side, so it reads as
          // the last step being in progress rather than everything done.
          const effectivePhase: TransferPhase =
            phase === "unconfirmed" ? steps[steps.length - 1].key : phase;
          const phases: TransferPhase[] = [
            ...steps.map((s) => s.key),
            "completed",
            "failed",
            "cancelled",
          ];
          const stepIndex = phases.indexOf(step.key);
          const currentIndex = phases.indexOf(effectivePhase);

          let stepStatus: "completed" | "active" | "pending" | "stopped" =
            "pending";
          if (phase === "failed" || phase === "cancelled") {
            // Only mark progress we actually know about; without a stopping
            // point the boxes stay neutral rather than claim steps finished.
            const stopIndex = stoppedAt ? phases.indexOf(stoppedAt) : -1;
            if (stopIndex >= 0 && stepIndex < stopIndex) stepStatus = "completed";
            else if (stopIndex === stepIndex) stepStatus = "stopped";
          } else if (phase === "completed") {
            stepStatus = "completed";
          } else if (currentIndex > stepIndex) {
            stepStatus = "completed";
          } else if (currentIndex === stepIndex) {
            stepStatus = "active";
          }

          return (
            <div
              key={step.key}
              className={`rounded-md border p-2.5 text-center text-xs ${
                stepStatus === "completed"
                  ? "border-primary/30 bg-primary/5 text-primary"
                  : stepStatus === "active"
                    ? "border-primary bg-primary/10 text-primary font-medium"
                    : stepStatus === "stopped"
                      ? "border-danger-fg/50 bg-danger-bg text-danger-fg font-medium"
                      : "border-border text-muted-foreground"
              }`}
            >
              {step.label}
            </div>
          );
        })}
      </div>

    </div>
  );
}

/**
 * What was packaged, as one plain line, with the IDs behind it collapsed.
 * Rendered after the run's outcome so the result reads first.
 */
export function RunTechnicalDetails({
  chunkSetsMetadata,
  transferId,
}: {
  chunkSetsMetadata: ChunkSetMetadata[];
  transferId: string | null;
}) {
  const totalItems = chunkSetsMetadata.reduce(
    (sum, cs) => sum + (cs.TotalItemCount ?? 0),
    0,
  );
  if (chunkSetsMetadata.length === 0 && !transferId) return null;

  return (
    <div className="space-y-2">
      {chunkSetsMetadata.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {totalItems.toLocaleString()} item{totalItems !== 1 ? "s" : ""} in{" "}
          {chunkSetsMetadata.length} package
          {chunkSetsMetadata.length !== 1 ? "s" : ""}
        </p>
      )}
      <Collapsible>
        <CollapsibleTrigger className="group flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground">
          <ChevronRight className="size-3.5 transition-transform group-data-[state=open]:rotate-90" />
          Technical details
        </CollapsibleTrigger>
        <CollapsibleContent className="mt-2 space-y-2">
          {transferId && (
            <p className="text-xs text-muted-foreground font-mono">
              Transfer ID: {transferId}
            </p>
          )}
          {chunkSetsMetadata.length > 0 && (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Chunk Set ID</TableHead>
                  <TableHead className="text-right">Chunks</TableHead>
                  <TableHead className="text-right">Items</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {chunkSetsMetadata.map((cs) => (
                  <TableRow key={cs.ChunkSetId}>
                    <TableCell className="font-mono text-xs">
                      {cs.ChunkSetId}
                    </TableCell>
                    <TableCell className="text-right">{cs.ChunkCount}</TableCell>
                    <TableCell className="text-right">
                      {cs.TotalItemCount}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
