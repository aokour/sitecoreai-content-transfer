"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useRestorePreview } from "@/hooks/use-restore-preview";
import type { PathPreview } from "@/hooks/use-restore-preview";
import {
  MERGE_STRATEGY_OPTIONS,
  SCOPE_OPTIONS,
  isDestructiveStrategy,
  type DataTreeItem,
  type MergeStrategy,
} from "@/lib/content-transfer";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  FilePlus2,
  Pencil,
  RefreshCw,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";

// The "what will this do to the destination" list shared by the transfer
// Review step and the restore Preview step. Each path is a compact row; the
// destination is queried only when a row is expanded.

function strategyLabel(s: MergeStrategy) {
  return MERGE_STRATEGY_OPTIONS.find((o) => o.value === s)?.label ?? s;
}

function scopeLabel(s: DataTreeItem["scope"]) {
  return SCOPE_OPTIONS.find((o) => o.value === s)?.label ?? s;
}

export function formatDate(value?: string) {
  if (!value) return null;
  // Sitecore returns ISO-8601 basic format, e.g. 20260907T131500Z
  const iso = /^\d{8}T\d{6}/.test(value)
    ? `${value.slice(0, 4)}-${value.slice(4, 6)}-${value.slice(6, 8)}T${value.slice(9, 11)}:${value.slice(11, 13)}:${value.slice(13, 15)}Z`
    : value;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString();
}

export function DestinationState({
  preview,
  operation = "restore",
  missingText = "This path will be created.",
}: {
  preview: PathPreview;
  /** Names the run in the error copy ("The restore can still run…"). */
  operation?: "restore" | "transfer";
  /** What happens when the path is not in the destination yet. */
  missingText?: string;
}) {
  const [expanded, setExpanded] = useState(false);

  if (preview.status === "loading") {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        Checking the destination…
      </div>
    );
  }

  if (preview.status === "error") {
    return (
      <Alert variant="warning">
        <AlertDescription className="text-xs">
          Could not read this path in the destination: {preview.error}. The{" "}
          {operation} can still run, but its effect here is unknown.
        </AlertDescription>
      </Alert>
    );
  }

  if (preview.status === "missing") {
    return (
      <div className="flex items-start gap-2 text-sm">
        <FilePlus2 className="size-4 text-success-fg mt-0.5 shrink-0" />
        <div>
          <p className="font-medium">Not in the destination</p>
          <p className="text-xs text-muted-foreground">{missingText}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-start gap-2 text-sm">
        <RefreshCw className="size-4 text-primary mt-0.5 shrink-0" />
        <div className="min-w-0">
          <p className="font-medium">Already in the destination</p>
          <div className="text-xs text-muted-foreground space-y-0.5 mt-0.5">
            {preview.templateName && <p>Template: {preview.templateName}</p>}
            {preview.updated && <p>Updated: {formatDate(preview.updated)}</p>}
            {preview.updatedBy && <p>By: {preview.updatedBy}</p>}
          </div>
        </div>
      </div>

      {preview.children.length > 0 && (
        <div className="pl-6">
          <Button
            variant="ghost"
            size="sm"
            className="h-7 px-2 -ml-2 text-xs"
            onClick={() => setExpanded((v) => !v)}
          >
            {expanded ? (
              <ChevronDown className="size-3.5 mr-1" />
            ) : (
              <ChevronRight className="size-3.5 mr-1" />
            )}
            {preview.children.length}
            {preview.childrenTruncated ? "+" : ""} direct child
            {preview.children.length === 1 ? "" : "ren"} currently here
          </Button>
          {expanded && (
            <div className="mt-1 rounded-md border divide-y max-h-64 overflow-y-auto">
              {preview.children.map((c) => (
                <div
                  key={c.itemId}
                  className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs"
                >
                  <span className="truncate font-medium">{c.name}</span>
                  <span className="text-muted-foreground shrink-0">
                    {c.templateName}
                  </span>
                </div>
              ))}
              {preview.childrenTruncated && (
                <p className="px-2.5 py-1.5 text-xs text-muted-foreground">
                  Only the first {preview.children.length} children are shown.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export interface ImpactPath {
  key: string;
  /** Shown in the row, e.g. "/sitecore/content/Home/*" for a children group. */
  displayPath: string;
  /** Checked against the destination when the row is expanded. */
  queryPath: string;
  scope: DataTreeItem["scope"];
  mergeStrategy: MergeStrategy;
  /** Extra neutral badge, e.g. "3 of 5 children". */
  extraBadge?: string;
  /** Column heading for what is being written, e.g. "From QA" / "In this archive". */
  fromHeading: string;
  fromText: string;
  fromMeta?: string;
  /** "Item" or "Folder", used in the destination column heading. */
  destinationNoun: "Item" | "Folder";
  missingText: string;
  /** What the strategy will do, shown at the bottom of the expanded row. */
  outcome: string;
}

function PathDetails({
  path,
  destinationName,
  destinationContextId,
  operation,
}: {
  path: ImpactPath;
  destinationName: string;
  destinationContextId: string | null;
  operation: "transfer" | "restore";
}) {
  const trees = useMemo<DataTreeItem[]>(
    () => [
      {
        itemPath: path.queryPath,
        scope: path.scope,
        mergeStrategy: path.mergeStrategy,
      },
    ],
    [path.queryPath, path.scope, path.mergeStrategy],
  );
  const { previews, isLoading, refetch } = useRestorePreview(
    trees,
    destinationContextId,
  );
  const preview = previews[path.queryPath];

  return (
    <div className="border-t">
      <div className="grid gap-4 px-4 py-3 sm:grid-cols-2">
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            {path.fromHeading}
          </p>
          <p className="text-sm">{path.fromText}</p>
          {path.fromMeta && (
            <p className="text-xs text-muted-foreground">{path.fromMeta}</p>
          )}
        </div>
        <div className="space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              {path.destinationNoun} in {destinationName} now
            </p>
            <Button
              variant="ghost"
              size="xs"
              onClick={refetch}
              disabled={isLoading}
              className="-my-1"
            >
              <RefreshCw className="size-3 mr-1" />
              Re-check
            </Button>
          </div>
          {preview ? (
            <DestinationState
              preview={preview}
              operation={operation}
              missingText={path.missingText}
            />
          ) : (
            <p className="text-sm text-muted-foreground">
              Select a destination to compare.
            </p>
          )}
        </div>
      </div>
      <p className="border-t bg-muted/40 px-4 py-3 text-xs text-muted-foreground rounded-b-lg">
        {path.outcome}
      </p>
    </div>
  );
}

interface ImpactPathListProps {
  heading: ReactNode;
  paths: ImpactPath[];
  /** Number of paths actually sent (children groups count each child). */
  pathCount: number;
  destinationName: string;
  destinationContextId: string | null;
  operation: "transfer" | "restore";
  /** Optional "Change" action, e.g. back to the item step. */
  onEdit?: () => void;
  editLabel?: string;
}

export function ImpactPathList({
  heading,
  paths,
  pathCount,
  destinationName,
  destinationContextId,
  operation,
  onEdit,
  editLabel = "Change items",
}: ImpactPathListProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const allExpanded =
    paths.length > 0 && paths.every((p) => expanded.has(p.key));
  const destructiveCount = paths.filter((p) =>
    isDestructiveStrategy(p.mergeStrategy),
  ).length;

  function toggle(key: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  return (
    <section className="space-y-3" aria-labelledby={`${operation}-paths-heading`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="space-y-1">
          <h4 id={`${operation}-paths-heading`} className="text-sm font-medium">
            {heading}
          </h4>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>
              {pathCount} path{pathCount !== 1 ? "s" : ""}
            </span>
            {destructiveCount > 0 && (
              <span className="flex items-center gap-1 text-foreground">
                <AlertTriangle className="size-3 text-danger-fg" />
                {destructiveCount} set to Override Tree
              </span>
            )}
            <span>Expand a path to check it against {destinationName}.</span>
          </p>
        </div>
        <div className="flex items-center gap-1">
          {paths.length > 1 && (
            <Button
              variant="ghost"
              size="xs"
              onClick={() =>
                setExpanded(
                  allExpanded ? new Set() : new Set(paths.map((p) => p.key)),
                )
              }
            >
              {allExpanded ? "Collapse all" : "Expand all"}
            </Button>
          )}
          {onEdit && (
            <Button
              variant="ghost"
              size="xs"
              onClick={onEdit}
              aria-label={editLabel}
            >
              <Pencil className="size-3 mr-1" />
              Change
            </Button>
          )}
        </div>
      </div>

      <ul className="rounded-lg border divide-y">
        {paths.map((path) => {
          const isOpen = expanded.has(path.key);
          const destructive = isDestructiveStrategy(path.mergeStrategy);
          const detailsId = `${operation}-path-${path.key.replace(/[^a-zA-Z0-9]/g, "-")}`;
          return (
            <li key={path.key}>
              <button
                type="button"
                onClick={() => toggle(path.key)}
                aria-expanded={isOpen}
                aria-controls={detailsId}
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
              >
                <ChevronRight
                  className={cn(
                    "size-4 shrink-0 text-muted-foreground transition-transform",
                    isOpen && "rotate-90",
                  )}
                />
                <code className="min-w-0 flex-1 truncate font-mono text-xs">
                  {path.displayPath}
                </code>
                {path.extraBadge && (
                  <Badge colorScheme="neutral" size="sm" className="shrink-0">
                    {path.extraBadge}
                  </Badge>
                )}
                <Badge colorScheme="primary" size="sm" className="shrink-0">
                  {scopeLabel(path.scope)}
                </Badge>
                <Badge
                  colorScheme={destructive ? "danger" : "neutral"}
                  size="sm"
                  className="shrink-0"
                >
                  {strategyLabel(path.mergeStrategy)}
                </Badge>
              </button>
              {isOpen && (
                <div id={detailsId}>
                  <PathDetails
                    path={path}
                    destinationName={destinationName}
                    destinationContextId={destinationContextId}
                    operation={operation}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
