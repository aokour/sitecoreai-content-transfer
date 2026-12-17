"use client";

import type { BackupManifest } from "@/lib/backup-archive";
import { manifestDataTrees } from "@/lib/backup-archive";
import type { MergeStrategy } from "@/lib/content-transfer";
import { useMemo } from "react";
import { ImpactPathList, type ImpactPath } from "./impact-path-list";

/** What each merge strategy does to items already in the destination. */
const OUTCOME_COPY: Record<MergeStrategy, string> = {
  OverrideExistingItem:
    "Items in the archive overwrite their counterparts in the destination. Destination items that are not in the archive are left alone.",
  KeepExistingItem:
    "Items that already exist in the destination are left untouched. Only items missing from the destination are created.",
  LatestWin:
    "For each item, whichever copy was modified most recently wins. Because the archive's contents cannot be read, which side wins per item cannot be predicted here.",
  OverrideExistingTree:
    "The tree under this path in the destination is replaced. Items there that aren't in the archive will be deleted. The archive's contents can't be read, so those deletions can't be listed here.",
};

interface RestorePreviewProps {
  manifest: BackupManifest;
  destinationContextId: string | null;
  destinationName: string;
}

/**
 * The restore Preview step: every path the archive declares as a compact row,
 * the same list the transfer Review step uses. Expanding a row compares what
 * the manifest declares with what is in the destination right now. The
 * Override Tree acknowledgement lives in the Start Restore confirmation.
 */
export function RestorePreview({
  manifest,
  destinationContextId,
  destinationName,
}: RestorePreviewProps) {
  const paths = useMemo<ImpactPath[]>(() => {
    const captured = `Captured ${
      manifest.createdAt
        ? new Date(manifest.createdAt).toLocaleString()
        : "at an unknown time"
    }${manifest.createdBy?.name ? ` by ${manifest.createdBy.name}` : ""}.`;
    return manifestDataTrees(manifest).map((tree, i) => ({
      key: `${i}:${tree.itemPath}`,
      displayPath: tree.itemPath,
      queryPath: tree.itemPath,
      scope: tree.scope,
      mergeStrategy: tree.mergeStrategy,
      fromHeading: "In this archive",
      fromText:
        tree.scope === "SingleItem"
          ? "This item only"
          : "This item and all its descendants",
      fromMeta: captured,
      destinationNoun: "Item",
      missingText: "This path will be created.",
      outcome: OUTCOME_COPY[tree.mergeStrategy],
    }));
  }, [manifest]);

  return (
    <div className="space-y-4">
      {/* The archive is encrypted and imported whole, so this is a report
          of its declared paths, not a selection. */}
      <p className="text-xs text-muted-foreground">
        A backup is restored as a whole. Its contents are encrypted, so each
        path shows what the archive declares next to what&apos;s in{" "}
        {destinationName} right now.
      </p>
      <ImpactPathList
        heading={<>What this backup will write to {destinationName}</>}
        paths={paths}
        pathCount={paths.length}
        destinationName={destinationName}
        destinationContextId={destinationContextId}
        operation="restore"
      />
    </div>
  );
}
