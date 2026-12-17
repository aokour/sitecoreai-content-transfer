"use client";

import { Button } from "@/components/ui/button";
import {
  compileDataTrees,
  getIncludedChildPaths,
  getSelectionPath,
  type ItemSelection,
  type MergeStrategy,
} from "@/lib/content-transfer";
import { ArrowRight, Pencil } from "lucide-react";
import { useMemo } from "react";
import { ImpactPathList, type ImpactPath } from "./impact-path-list";

/** What each merge strategy does to the destination, in transfer terms. */
function outcomeCopy(
  strategy: MergeStrategy,
  source: string,
  destination: string,
): string {
  switch (strategy) {
    case "OverrideExistingItem":
      return `Items from ${source} overwrite their counterparts in ${destination}. Items that only exist in ${destination} are left alone.`;
    case "KeepExistingItem":
      return `Items that already exist in ${destination} are left untouched. Only items missing from ${destination} are created.`;
    case "LatestWin":
      return "For each item, whichever copy was changed most recently wins.";
    case "OverrideExistingTree":
      return `The tree under this path in ${destination} is replaced. Items there that aren't in ${source} will be deleted.`;
  }
}

interface TransferReviewProps {
  selections: ItemSelection[];
  label: string;
  sourceName: string;
  destinationName: string;
  destinationContextId: string | null;
  onEditEnvironments: () => void;
  onEditItems: () => void;
}

/**
 * Review step for a live transfer: restates the route and lists every
 * selection as a compact row (shared with the restore Preview step).
 * Expanding a row shows what is in the destination right now next to what
 * the chosen merge strategy will do.
 */
export function TransferReview({
  selections,
  label,
  sourceName,
  destinationName,
  destinationContextId,
  onEditEnvironments,
  onEditItems,
}: TransferReviewProps) {
  const paths = useMemo<ImpactPath[]>(
    () =>
      selections.map((sel) => {
        const path = getSelectionPath(sel);
        const isGroup = sel.kind === "children";
        const single = sel.scope === "SingleItem";
        return {
          key: `${sel.kind}:${path}`,
          displayPath: isGroup ? `${path}/*` : path,
          queryPath: path,
          scope: sel.scope,
          mergeStrategy: sel.mergeStrategy,
          extraBadge: isGroup
            ? `${getIncludedChildPaths(sel).length} of ${sel.childPaths.length} children`
            : undefined,
          fromHeading: `From ${sourceName}`,
          fromText: isGroup
            ? single
              ? "Each included child, without its descendants"
              : "Each included child and all its descendants"
            : single
              ? "This item only"
              : "This item and all its descendants",
          destinationNoun: isGroup ? "Folder" : "Item",
          missingText: isGroup
            ? "This folder isn't in the destination yet."
            : "This path will be created.",
          outcome: outcomeCopy(sel.mergeStrategy, sourceName, destinationName),
        };
      }),
    [selections, sourceName, destinationName],
  );

  return (
    <div className="space-y-6">
      {/* Route */}
      <section className="rounded-lg border p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-medium">Environments</h4>
          <Button
            variant="ghost"
            size="xs"
            onClick={onEditEnvironments}
            aria-label="Change environments"
          >
            <Pencil className="size-3 mr-1" />
            Change
          </Button>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <div className="flex-1 min-w-0 rounded-md bg-muted p-2.5 text-center">
            <p className="font-medium break-words">{sourceName}</p>
            <p className="text-xs text-muted-foreground mt-0.5">Read from</p>
          </div>
          <ArrowRight className="size-5 text-muted-foreground shrink-0" />
          <div className="flex-1 min-w-0 rounded-md border border-primary/40 bg-primary-bg p-2.5 text-center">
            <p className="font-medium break-words">{destinationName}</p>
            <p className="text-xs text-primary-fg mt-0.5">Written to</p>
          </div>
        </div>
        {label && (
          <p className="text-xs text-muted-foreground">
            Label: <span className="text-foreground">{label}</span>
          </p>
        )}
      </section>

      <ImpactPathList
        heading={<>What will be written to {destinationName}</>}
        paths={paths}
        pathCount={compileDataTrees(selections).length}
        destinationName={destinationName}
        destinationContextId={destinationContextId}
        operation="transfer"
        onEdit={onEditItems}
      />
    </div>
  );
}
