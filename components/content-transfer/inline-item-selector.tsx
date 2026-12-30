"use client";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { Kbd } from "@/components/ui/kbd";
import { Separator } from "@/components/ui/separator";
import type { DualTreeNode } from "@/hooks/use-dual-tree";
import { setFirstRunTipSeen } from "@/hooks/use-first-run-tip";
import { useDualTree } from "@/hooks/use-dual-tree";
import {
  compileDataTrees,
  getIncludedChildPaths,
  getSelectionPath,
  isDestructiveStrategy,
  MERGE_STRATEGY_OPTIONS,
  strategyDescription,
  SCOPE_OPTIONS,
  type ChildrenSelection,
  type ItemSelection,
  type MergeStrategy,
  type TransferScope,
} from "@/lib/content-transfer";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  CloudOff,
  Trash2,
  Undo2,
} from "lucide-react";
import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";
import { ItemFieldComparison } from "./item-field-comparison";
import { ItemPickerGuide } from "./item-picker-guide";
import { DualTreePane, type TreeSelectionApi } from "./sitecore-item-tree";
import { TemplateNamesToggle } from "./template-names-toggle";

const TREE_ROOT = "/sitecore";

const DEFAULT_SCOPE: TransferScope = "ItemAndDescendants";
const DEFAULT_STRATEGY: MergeStrategy = "OverrideExistingItem";

/** What the add modal is adding: one item, or every child of a folder. */
type AddModalTarget =
  | { mode: "item"; node: DualTreeNode }
  | { mode: "children"; node: DualTreeNode; childPaths: string[] };

function lastSegment(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** For each selection index, the path of another selection's Item &
 *  Descendants entry that already covers (some of) its items, if any. */
function findCoveredSelections(selections: ItemSelection[]): Map<number, string> {
  const compiled = selections.map((sel) => compileDataTrees([sel]));
  const covered = new Map<number, string>();
  for (let i = 0; i < compiled.length; i++) {
    search: for (const item of compiled[i]) {
      for (let j = 0; j < compiled.length; j++) {
        if (i === j) continue;
        for (const other of compiled[j]) {
          if (
            other.scope === "ItemAndDescendants" &&
            item.itemPath.startsWith(other.itemPath + "/")
          ) {
            covered.set(i, other.itemPath);
            break search;
          }
        }
      }
    }
  }
  return covered;
}

interface InlineItemSelectorProps {
  items: ItemSelection[];
  onChange: (items: ItemSelection[]) => void;
  sourceContextId: string | null;
  destinationContextId: string | null;
  sourceEnvName?: string;
  destinationEnvName?: string;
  label: string;
  onLabelChange: (label: string) => void;
  /** Controls presentation copy and whether the destination comparison pane
   *  is rendered. Defaults to the existing transfer experience. */
  mode?: "transfer" | "backup";
}

export function InlineItemSelector({
  items,
  onChange,
  sourceContextId,
  destinationContextId,
  sourceEnvName,
  destinationEnvName,
  label,
  onLabelChange,
  mode = "transfer",
}: InlineItemSelectorProps) {
  const [expandedPaths, setExpandedPaths] = useState<Set<string>>(new Set());
  const [focusedNode, setFocusedNode] = useState<DualTreeNode | null>(null);
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);
  const [addModal, setAddModal] = useState<AddModalTarget | null>(null);
  // Groups in the Selected Items list whose excluded-children list is open.
  const [openExclusions, setOpenExclusions] = useState<Set<string>>(new Set());
  const [modalScope, setModalScope] = useState<TransferScope>(DEFAULT_SCOPE);
  const [modalStrategy, setModalStrategy] = useState<MergeStrategy>(DEFAULT_STRATEGY);

  const {
    getDualChildren,
    expandNode,
    isLoadingPath,
    getError,
    hasMoreChildren,
    loadMoreChildren,
  } = useDualTree(
    sourceContextId,
    destinationContextId
  );

  function handleToggleExpand(path: string) {
    setExpandedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function handleNodeSelect(node: DualTreeNode) {
    setFocusedNode(node);
    setIsComparisonOpen(false);
  }

  function openAddModal(target: AddModalTarget) {
    setAddModal(target);
    setModalScope(DEFAULT_SCOPE);
    setModalStrategy(DEFAULT_STRATEGY);
  }

  function handleRequestAdd(node: DualTreeNode) {
    openAddModal({ mode: "item", node });
  }

  function handleConfirmAdd() {
    if (!addModal) return;
    const { node } = addModal;
    if (addModal.mode === "item") {
      if (!items.some((i) => i.kind === "item" && i.itemPath === node.path)) {
        onChange([
          ...items,
          { kind: "item", itemPath: node.path, scope: modalScope, mergeStrategy: modalStrategy },
        ]);
      }
    } else if (!items.some((i) => i.kind === "children" && i.parentPath === node.path)) {
      onChange([
        ...items,
        {
          kind: "children",
          parentPath: node.path,
          childPaths: addModal.childPaths,
          excludedPaths: [],
          scope: modalScope,
          mergeStrategy: modalStrategy,
        },
      ]);
    }
    setAddModal(null);
    // Whoever has added an item no longer needs the "New here?" prompts.
    setFirstRunTipSeen("item-picker", true);
    setFirstRunTipSeen("dashboard-intro", true);
  }

  function updateItem(
    index: number,
    patch: { scope?: TransferScope; mergeStrategy?: MergeStrategy },
  ) {
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function removeItem(index: number) {
    onChange(items.filter((_, i) => i !== index));
  }

  function toggleChildExclusion(parentPath: string, childPath: string) {
    onChange(
      items.map((sel) => {
        if (sel.kind !== "children" || sel.parentPath !== parentPath) return sel;
        const excluded = sel.excludedPaths.includes(childPath)
          ? sel.excludedPaths.filter((p) => p !== childPath)
          : [...sel.excludedPaths, childPath];
        return { ...sel, excludedPaths: excluded };
      }),
    );
  }

  function toggleExclusionsOpen(parentPath: string) {
    setOpenExclusions((prev) => {
      const next = new Set(prev);
      if (next.has(parentPath)) next.delete(parentPath);
      else next.add(parentPath);
      return next;
    });
  }

  // Lookups for the tree: which rows are group parents / group members.
  const { groupsByParent, membershipByChild } = useMemo(() => {
    const groupsByParent = new Map<string, ChildrenSelection>();
    const membershipByChild = new Map<string, { parentPath: string; excluded: boolean }>();
    for (const sel of items) {
      if (sel.kind !== "children") continue;
      groupsByParent.set(sel.parentPath, sel);
      const excluded = new Set(sel.excludedPaths);
      for (const child of sel.childPaths) {
        membershipByChild.set(child, {
          parentPath: sel.parentPath,
          excluded: excluded.has(child),
        });
      }
    }
    return { groupsByParent, membershipByChild };
  }, [items]);

  // Every path that will actually be sent — drives the tree's check marks.
  const existingPaths = useMemo(
    () => compileDataTrees(items).map((i) => i.itemPath),
    [items],
  );

  const selectionApi: TreeSelectionApi = {
    onAddAllChildren: (node, childPaths) =>
      openAddModal({ mode: "children", node, childPaths }),
    getChildGroup: (path) => {
      const group = groupsByParent.get(path);
      return group
        ? { included: getIncludedChildPaths(group).length, total: group.childPaths.length }
        : null;
    },
    getChildGroupMembership: (path) => membershipByChild.get(path) ?? null,
    onToggleChildExclusion: toggleChildExclusion,
    isAddedWithDescendants: (path) =>
      items.some(
        (i) => i.kind === "item" && i.itemPath === path && i.scope === "ItemAndDescendants",
      ),
  };

  const overlaps = findCoveredSelections(items);
  const totalItemCount = existingPaths.length;
  const isBackup = mode === "backup";
  const addActionLabel = isBackup ? "Add to Backup" : "Add to Transfer";
  const addedLabel = isBackup ? "Added to backup" : "Added to transfer";
  // A backup has no destination yet, so its strategy is framed as what the
  // restore will do later.
  const strategyFieldLabel = isBackup ? "When Restored" : "Merge Strategy";

  return (
    <div className="space-y-0">
      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-6 gap-y-1 px-1 py-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5">
          <span className="inline-block size-2.5 rounded-sm bg-primary/20 border border-primary/40" />
          {isBackup ? "Focused item" : "Focused (previewing)"}
        </span>
        <span className="flex items-center gap-1.5">
          <Check className="size-3.5 text-primary" />
          {addedLabel}
        </span>
        {!isBackup && (
          <>
            <span className="flex items-center gap-1.5">
              <CloudOff className="size-3.5 opacity-50" />
              <span className="italic opacity-60">Not in this environment</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2 rounded-full bg-amber-400 dark:bg-amber-500" />
              Modified (revision differs)
            </span>
          </>
        )}
        <span className="hidden min-[108rem]:flex items-center gap-1 ml-auto">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> move
          <Kbd className="ml-2">→</Kbd> expand
          <Kbd className="ml-2">Enter</Kbd> preview
          <Kbd className="ml-2">A</Kbd> add
        </span>
        {/* View option for the trees below — sits with the legend, which
            already describes how rows are drawn. The key hint above takes the
            right edge on wide screens; otherwise the toggle does (the keys are
            also listed in Tips and Help). */}
        <TemplateNamesToggle className="ml-auto min-[108rem]:ml-0" />
        <ItemPickerGuide mode={mode} />
      </div>

      {/* Column headers */}
      <div
        className={cn(
          "grid border rounded-t-lg overflow-hidden",
          isBackup ? "grid-cols-1" : "grid-cols-[3fr_2fr] divide-x md:grid-cols-2",
        )}
      >
        <div className="px-4 py-2.5 bg-muted/30">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Source
          </p>
          {sourceEnvName && (
            <p className="text-xs font-medium text-foreground mt-0.5 truncate">
              {sourceEnvName}
            </p>
          )}
        </div>
        {!isBackup && (
          <div className="px-4 py-2.5 bg-muted/30">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Destination
            </p>
            {destinationEnvName && (
              <p className="text-xs font-medium text-foreground mt-0.5 truncate">
                {destinationEnvName}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Dual-pane tree */}
      {sourceContextId ? (
        <ScrollArea className="h-[480px] border border-t-0 rounded-b-lg">
          <div
            className={cn(
              "grid",
              isBackup ? "grid-cols-1" : "grid-cols-[3fr_2fr] divide-x md:grid-cols-2",
            )}
          >
            <div className="@container/pane px-1 py-2 min-w-0 sm:px-3">
              <DualTreePane
                side="source"
                rootPath={TREE_ROOT}
                getDualChildren={getDualChildren}
                expandNode={expandNode}
                isLoadingPath={isLoadingPath}
                getError={getError}
                hasMoreChildren={hasMoreChildren}
                loadMoreChildren={loadMoreChildren}
                selectedPath={focusedNode?.path ?? null}
                onSelect={handleNodeSelect}
                expandedPaths={expandedPaths}
                onToggleExpand={handleToggleExpand}
                existingPaths={existingPaths}
                onAdd={handleRequestAdd}
                addActionLabel={addActionLabel}
                addedLabel={addedLabel}
                selectionApi={selectionApi}
                ariaLabel={`${sourceEnvName ?? "Source"} content tree`}
              />
            </div>
            {!isBackup && (
              <div className="@container/pane px-1 py-2 min-w-0 sm:px-3">
                {destinationContextId ? (
                  <DualTreePane
                    side="destination"
                    rootPath={TREE_ROOT}
                    getDualChildren={getDualChildren}
                    expandNode={expandNode}
                    isLoadingPath={isLoadingPath}
                    getError={getError}
                    hasMoreChildren={hasMoreChildren}
                    loadMoreChildren={loadMoreChildren}
                    selectedPath={focusedNode?.path ?? null}
                    onSelect={handleNodeSelect}
                    expandedPaths={expandedPaths}
                    onToggleExpand={handleToggleExpand}
                  />
                ) : (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    Select a destination environment to see the comparison.
                  </div>
                )}
              </div>
            )}
          </div>
        </ScrollArea>
      ) : (
        <div className="border border-t-0 rounded-b-lg py-16 text-center text-sm text-muted-foreground">
          Select a source environment to browse the content tree.
        </div>
      )}

      {/* Collapsible field comparison — shown when a source node is focused */}
      {!isBackup &&
        focusedNode &&
        focusedNode.existsInSource &&
        sourceContextId && (
          <div className="mt-3 space-y-2">
            {/* Collapsible field comparison */}
            <div className="border rounded-lg overflow-hidden">
              <button
                type="button"
                className="w-full flex items-center justify-between px-4 py-2.5 bg-muted/20 hover:bg-muted/40 transition-colors text-left"
                aria-expanded={isComparisonOpen}
                onClick={() => setIsComparisonOpen((o) => !o)}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground shrink-0">
                    Field Comparison
                  </span>
                  {focusedNode.isDifferent && (
                    <span className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400 font-medium shrink-0">
                      <AlertTriangle className="size-3" />
                      modified
                    </span>
                  )}
                  {!focusedNode.existsInDestination && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground shrink-0 italic">
                      <CloudOff className="size-3" />
                      new in destination
                    </span>
                  )}
                </div>
                <ChevronDown
                  className={cn(
                    "size-4 text-muted-foreground transition-transform shrink-0",
                    isComparisonOpen && "rotate-180"
                  )}
                />
              </button>

              {isComparisonOpen && (
                <ItemFieldComparison
                  path={focusedNode.path}
                  sourceContextId={sourceContextId}
                  destinationContextId={destinationContextId}
                  itemExistsInDestination={focusedNode.existsInDestination}
                />
              )}
            </div>
          </div>
        )}

      <Separator className="my-6" />

      {/* Selected items list */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-medium">
            {isBackup ? "Items to Back Up" : "Selected Items"}
          </h3>
          {totalItemCount > 0 && (
            <Badge colorScheme="primary" size="sm">
              {totalItemCount}
            </Badge>
          )}
        </div>

        {overlaps.size > 0 && (
          <Alert variant="warning">
            <AlertTriangle className="size-4" />
            <AlertDescription>
              {overlaps.size === 1
                ? "1 selected entry is"
                : `${overlaps.size} selected entries are`}{" "}
              already covered by an ancestor with{" "}
              <strong>Item &amp; Descendants</strong> scope and will be{" "}
              {isBackup
                ? "included redundantly in the backup."
                : "transferred redundantly."}
            </AlertDescription>
          </Alert>
        )}

        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground py-3 text-center border rounded-lg border-dashed">
            Choose <span className="font-medium">{addActionLabel}</span> on an
            item in the tree above, or select it and press <Kbd>A</Kbd>.
          </p>
        ) : (
          <>
            {/* Column headers */}
            <div className="hidden md:grid md:grid-cols-[1fr_170px_190px_36px] gap-3 px-1">
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">
                Item Path
              </Label>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">
                Scope
              </Label>
              <Label className="text-xs text-muted-foreground uppercase tracking-wide">
                {strategyFieldLabel}
              </Label>
              <span />
            </div>

            {items.map((item, index) => {
              const path = getSelectionPath(item);
              const group = item.kind === "children" ? item : null;
              const includedCount = group ? getIncludedChildPaths(group).length : 0;
              const exclusionsOpen = group ? openExclusions.has(group.parentPath) : false;
              return (
              <div
                key={`${item.kind}:${path}`}
                className="flex flex-col md:grid md:grid-cols-[1fr_170px_190px_36px] gap-3 items-start md:items-center p-3 md:p-0 border md:border-0 rounded-lg md:rounded-none"
              >
                {/* Path (read-only display) */}
                <div className="w-full flex flex-col gap-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <code className="flex-1 min-w-0 font-mono text-sm truncate bg-muted/50 px-2 py-1.5 rounded border text-muted-foreground">
                      {group ? `${path}/*` : path}
                    </code>
                    {group && (
                      <Badge colorScheme="primary" size="sm" className="shrink-0">
                        {includedCount} of {group.childPaths.length} children
                      </Badge>
                    )}
                  </div>
                  {group && group.excludedPaths.length > 0 && (
                    <div className="text-xs">
                      <button
                        type="button"
                        className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
                        onClick={() => toggleExclusionsOpen(group.parentPath)}
                        aria-expanded={exclusionsOpen}
                      >
                        <ChevronDown
                          className={cn(
                            "size-3 transition-transform",
                            !exclusionsOpen && "-rotate-90",
                          )}
                        />
                        {group.excludedPaths.length} excluded
                      </button>
                      {exclusionsOpen && (
                        <ul className="mt-1 ml-4 space-y-0.5">
                          {group.excludedPaths.map((excludedPath) => (
                            <li key={excludedPath} className="flex items-center gap-2">
                              <span className="truncate line-through text-muted-foreground">
                                {lastSegment(excludedPath)}
                              </span>
                              <button
                                type="button"
                                className="flex items-center gap-1 text-primary hover:underline shrink-0"
                                onClick={() =>
                                  toggleChildExclusion(group.parentPath, excludedPath)
                                }
                              >
                                <Undo2 className="size-3" />
                                Include
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  {group && includedCount === 0 && (
                    <span className="flex items-center gap-1 text-xs text-danger-fg">
                      <AlertTriangle className="size-3 shrink-0" />
                      Every child is excluded, so nothing from this folder will be{" "}
                      {isBackup ? "backed up" : "transferred"}.
                    </span>
                  )}
                  {overlaps.has(index) && (
                    <span className="flex items-center gap-1 text-xs text-warning-fg">
                      <AlertTriangle className="size-3 shrink-0" />
                      Covered by{" "}
                      <code className="font-mono">{overlaps.get(index)}</code>
                    </span>
                  )}
                  {isDestructiveStrategy(item.mergeStrategy) && (
                    <span className="flex items-start gap-1 text-xs text-muted-foreground">
                      <AlertTriangle className="size-3 shrink-0 mt-0.5 text-danger-fg" />
                      <span>
                        Override Tree deletes items under this path in{" "}
                        {isBackup ? (
                          "the destination it is restored to"
                        ) : (
                          <span className="font-medium">
                            {destinationEnvName ?? "the destination"}
                          </span>
                        )}{" "}
                        that aren&apos;t in the source.
                      </span>
                    </span>
                  )}
                </div>

                {/* Scope */}
                <div className="w-full md:w-auto space-y-1">
                  <Label className="text-xs text-muted-foreground md:hidden">Scope</Label>
                  <Select
                    value={item.scope}
                    onValueChange={(v) => updateItem(index, { scope: v as TransferScope })}
                  >
                    <SelectTrigger className="w-full">
                      <span className="truncate text-sm font-medium">
                        {SCOPE_OPTIONS.find((o) => o.value === item.scope)?.label ?? item.scope}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {SCOPE_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          <div className="py-0.5">
                            <div className="font-medium text-sm">{opt.label}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {opt.description}
                            </div>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Merge strategy */}
                <div className="w-full md:w-auto space-y-1">
                  <Label className="text-xs text-muted-foreground md:hidden">{strategyFieldLabel}</Label>
                  <Select
                    value={item.mergeStrategy}
                    onValueChange={(v) => updateItem(index, { mergeStrategy: v as MergeStrategy })}
                  >
                    <SelectTrigger className="w-full">
                      <span className="truncate text-sm font-medium">
                        {MERGE_STRATEGY_OPTIONS.find((o) => o.value === item.mergeStrategy)?.label ?? item.mergeStrategy}
                      </span>
                    </SelectTrigger>
                    <SelectContent>
                      {MERGE_STRATEGY_OPTIONS.map((opt) => (
                        <SelectItem key={opt.value} value={opt.value}>
                          <div className="py-0.5">
                            <div className="font-medium text-sm">{opt.label}</div>
                            <div className="text-xs text-muted-foreground mt-0.5">
                              {strategyDescription(opt.value, mode)}
                            </div>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {/* Remove */}
                <div className="flex justify-end w-full md:w-auto">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => removeItem(index)}
                    className="text-muted-foreground hover:text-destructive shrink-0"
                    aria-label="Remove item"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              </div>
              );
            })}
          </>
        )}
      </div>

      {/* Operation label */}
      <div className="space-y-2 pt-4">
        <Label htmlFor="operation-label">
          {isBackup ? "Backup Label (optional)" : "Transfer Label (optional)"}
        </Label>
        <Input
          id="operation-label"
          placeholder={
            isBackup
              ? "e.g. Homepage content backup"
              : "e.g. Homepage content migration"
          }
          value={label}
          onChange={(e) => onLabelChange(e.target.value)}
          maxLength={100}
        />
        <p className="text-xs text-muted-foreground">
          {isBackup
            ? "A human-readable name used to identify the downloaded archive."
            : "A human-readable name to identify this transfer in the history."}
        </p>
      </div>

      {/* Add-item modal */}
      <Dialog open={!!addModal} onOpenChange={(open) => !open && setAddModal(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {addModal?.mode === "children"
                ? `Add all children of ${addModal.node.name}`
                : addActionLabel}
            </DialogTitle>
            {addModal && (
              <code className="font-mono text-xs text-muted-foreground break-all">
                {addModal.mode === "children" ? `${addModal.node.path}/*` : addModal.node.path}
              </code>
            )}
            {addModal?.mode === "children" && (
              <p className="text-sm text-muted-foreground">
                Adds the {addModal.childPaths.length} item
                {addModal.childPaths.length !== 1 ? "s" : ""} directly under{" "}
                <span className="font-medium text-foreground">{addModal.node.name}</span>,
                without {addModal.node.name} itself. The scope and merge strategy
                below apply to each of them. You can exclude individual items
                afterwards from the tree.
              </p>
            )}
          </DialogHeader>

          <div className="space-y-5">
            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Scope
              </Label>
              <Select
                value={modalScope}
                onValueChange={(v) => setModalScope(v as TransferScope)}
              >
                <SelectTrigger className="w-full">
                  <span className="truncate text-sm font-medium">
                    {SCOPE_OPTIONS.find((o) => o.value === modalScope)?.label ?? modalScope}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {SCOPE_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <div className="py-0.5">
                        <div className="font-medium text-sm">{opt.label}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">{opt.description}</div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {SCOPE_OPTIONS.find((o) => o.value === modalScope)?.description}
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {strategyFieldLabel}
              </Label>
              <Select
                value={modalStrategy}
                onValueChange={(v) => setModalStrategy(v as MergeStrategy)}
              >
                <SelectTrigger className="w-full">
                  <span className="truncate text-sm font-medium">
                    {MERGE_STRATEGY_OPTIONS.find((o) => o.value === modalStrategy)?.label ?? modalStrategy}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {MERGE_STRATEGY_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      <div className="py-0.5">
                        <div className="font-medium text-sm">{opt.label}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">{strategyDescription(opt.value, mode)}</div>
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p
                className={cn(
                  "flex items-start gap-1 text-xs",
                  "text-muted-foreground",
                )}
              >
                {isDestructiveStrategy(modalStrategy) && (
                  <AlertTriangle className="size-3 shrink-0 mt-0.5 text-danger-fg" />
                )}
                {strategyDescription(modalStrategy, mode)}
              </p>
              {isBackup && (
                <p className="text-xs text-muted-foreground">
                  This is saved in the backup and applied as-is when it&apos;s
                  restored. Only the destination is chosen then.
                </p>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAddModal(null)}>
              Cancel
            </Button>
            <Button onClick={handleConfirmAdd}>
              <Check className="size-4 mr-1.5" />
              {addModal?.mode === "children"
                ? `Add ${addModal.childPaths.length} item${addModal.childPaths.length !== 1 ? "s" : ""}`
                : addActionLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
