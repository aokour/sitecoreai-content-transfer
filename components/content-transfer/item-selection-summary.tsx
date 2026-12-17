"use client";

import { Badge } from "@/components/ui/badge";
import {
  MERGE_STRATEGY_OPTIONS,
  SCOPE_OPTIONS,
  compileDataTrees,
  getIncludedChildPaths,
  getSelectionPath,
  isDestructiveStrategy,
  type ChildrenSelection,
  type ItemSelection,
} from "@/lib/content-transfer";
import { cn } from "@/lib/utils";
import { ChevronDown } from "lucide-react";
import { useState } from "react";

/** Groups longer than this start collapsed to their first N children. */
const COLLAPSED_CHILD_LIMIT = 20;

function lastSegment(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** The children of one group, in tree order: included items as they will be
 *  sent, excluded ones struck through so the user can confirm both. */
function GroupChildList({ group }: { group: ChildrenSelection }) {
  const [showAll, setShowAll] = useState(false);
  const excluded = new Set(group.excludedPaths);
  const isLong = group.childPaths.length > COLLAPSED_CHILD_LIMIT;
  const visible =
    isLong && !showAll
      ? group.childPaths.slice(0, COLLAPSED_CHILD_LIMIT)
      : group.childPaths;

  return (
    <div className="ml-3 border-l pl-3">
      <ul className="space-y-0.5">
        {visible.map((path) => {
          const isExcluded = excluded.has(path);
          return (
            <li
              key={path}
              className="flex items-center gap-2 text-xs"
              title={path}
            >
              <code
                className={cn(
                  "font-mono truncate",
                  isExcluded && "line-through text-muted-foreground",
                )}
              >
                {lastSegment(path)}
              </code>
              {isExcluded && (
                <span className="shrink-0 text-muted-foreground italic">
                  excluded
                </span>
              )}
            </li>
          );
        })}
      </ul>
      {isLong && (
        <button
          type="button"
          className="mt-1 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
        >
          <ChevronDown
            className={cn("size-3 transition-transform", showAll && "rotate-180")}
          />
          {showAll
            ? "Show fewer"
            : `Show all ${group.childPaths.length} children`}
        </button>
      )}
    </div>
  );
}

/** Read-only summary of the selected items, used on the review/progress steps.
 *  A "children" group renders as one row followed by its full child list; the
 *  item count badge reflects the number of entries actually sent to the API. */
export function ItemSelectionSummary({
  selections,
}: {
  selections: ItemSelection[];
}) {
  const total = compileDataTrees(selections).length;

  return (
    <div className="rounded-lg border p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium">Content Items</h4>
        <Badge colorScheme="neutral" size="sm">
          {total} item{total !== 1 ? "s" : ""}
        </Badge>
      </div>
      <div className="space-y-3">
        {selections.map((sel) => {
          const scopeLabel =
            SCOPE_OPTIONS.find((s) => s.value === sel.scope)?.label ??
            sel.scope;
          const strategyLabel =
            MERGE_STRATEGY_OPTIONS.find((s) => s.value === sel.mergeStrategy)
              ?.label ?? sel.mergeStrategy;
          const path = getSelectionPath(sel);
          return (
            <div key={`${sel.kind}:${path}`} className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">
                  {sel.kind === "children" ? `${path}/*` : path}
                </code>
                {sel.kind === "children" && (
                  <Badge colorScheme="neutral" size="sm">
                    {getIncludedChildPaths(sel).length} of{" "}
                    {sel.childPaths.length} children
                    {sel.excludedPaths.length > 0 &&
                      ` · ${sel.excludedPaths.length} excluded`}
                  </Badge>
                )}
                <Badge colorScheme="primary" size="sm">
                  {scopeLabel}
                </Badge>
                <Badge
                  colorScheme={
                    isDestructiveStrategy(sel.mergeStrategy)
                      ? "danger"
                      : "neutral"
                  }
                  size="sm"
                >
                  {strategyLabel}
                </Badge>
              </div>
              {sel.kind === "children" && <GroupChildList group={sel} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
