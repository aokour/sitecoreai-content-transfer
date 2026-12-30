"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { DualTreeNode, SideFetchError } from "@/hooks/use-dual-tree";
import { useShowTemplateNames } from "@/hooks/use-show-template-names";
import { useSitecoreIcon } from "@/lib/sitecore-icon";
import { cn } from "@/lib/utils";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  CloudOff,
  File,
  Folder,
  FolderOpen,
  ListPlus,
  Undo2,
  X,
} from "lucide-react";
import { useEffect, useState } from "react";

// ── Keyboard navigation ────────────────────────────────────────────────────
// The source pane is an ARIA tree with a roving tabindex: exactly one row is
// in the tab order, and arrow keys move between the rows currently rendered.
// Rows are found through the DOM (document order = visual order, because
// collapsed children are never mounted), so rows stay free of index wiring.

const ROW_SELECTOR = "[data-tree-row]";

function visibleRows(from: HTMLElement): HTMLElement[] {
  const tree = from.closest('[role="tree"]');
  return tree ? Array.from(tree.querySelectorAll<HTMLElement>(ROW_SELECTOR)) : [];
}

function focusSibling(from: HTMLElement, offset: number | "first" | "last") {
  const rows = visibleRows(from);
  const index = rows.indexOf(from);
  const target =
    offset === "first"
      ? rows[0]
      : offset === "last"
        ? rows[rows.length - 1]
        : rows[index + offset];
  target?.focus();
}

function focusPath(from: HTMLElement, path: string) {
  visibleRows(from)
    .find((row) => row.dataset.treePath === path)
    ?.focus();
}

function parentPathOf(path: string): string {
  return path.slice(0, path.lastIndexOf("/"));
}

/** True when every ancestor between `rootPath` and `path` is expanded, i.e.
 *  the row for `path` is actually rendered. */
function isPathVisible(
  path: string,
  rootPath: string,
  expandedPaths: Set<string>,
): boolean {
  let parent = parentPathOf(path);
  while (parent.length > rootPath.length) {
    if (!expandedPaths.has(parent)) return false;
    parent = parentPathOf(parent);
  }
  return true;
}

// ── Dual-pane tree ─────────────────────────────────────────────────────────
// Used by the dual-pane tree picker to render source and destination sides
// with ghost nodes and modification indicators.

/** Shared by DualTreeRow (per-row) and DualTreePane (root-level) — a compact,
 * always-clickable, keyboard/touch-accessible indicator for a children-fetch
 * error on one side. "kind" only changes color/message, not interactivity. */
function ChildrenFetchErrorIndicator({
  error,
  onRetry,
}: {
  error: SideFetchError;
  onRetry: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className={cn(
            "shrink-0",
            error.kind === "hard" ? "text-danger-fg" : "text-warning-fg",
          )}
          onClick={(e) => {
            e.stopPropagation();
            onRetry();
          }}
        >
          <AlertTriangle className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent>{error.message} — click to retry</TooltipContent>
    </Tooltip>
  );
}

/** A row offering to fetch the next page of children for a path. Rendered at
 * the same height/indentation on both sides so the panes stay aligned — only
 * the source side is an actual clickable control, mirroring the expand
 * chevron pattern above. */
function LoadMoreRow({
  side,
  depth,
  isLoading,
  onLoadMore,
}: {
  side: "source" | "destination";
  depth: number;
  isLoading: boolean;
  onLoadMore: () => void;
}) {
  return (
    <div
      className="flex h-8 items-center"
      style={{ paddingLeft: `${8 + depth * 16}px` }}
    >
      {side === "source" && (
        <button
          type="button"
          disabled={isLoading}
          onClick={(e) => {
            e.stopPropagation();
            onLoadMore();
          }}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {isLoading ? <Spinner className="size-3" /> : <ChevronDown className="size-3" />}
          Load more
        </button>
      )}
    </div>
  );
}

/** Optional hooks into the item selection, used by the source pane to offer
 *  "Add all children" on folders and include/exclude toggles on the children
 *  of such a group. All path-based so rows stay cheap to render. */
export interface TreeSelectionApi {
  /** Adds every (source-side) child of `node` as one group. */
  onAddAllChildren: (node: DualTreeNode, childPaths: string[]) => void;
  /** Non-null when `path` is the parent of a children group. */
  getChildGroup: (path: string) => { included: number; total: number } | null;
  /** Non-null when `path` is a member of a children group. */
  getChildGroupMembership: (
    path: string,
  ) => { parentPath: string; excluded: boolean } | null;
  onToggleChildExclusion: (parentPath: string, childPath: string) => void;
  /** True when `path` itself is added with Item & Descendants scope, which
   *  already covers all its children. */
  isAddedWithDescendants: (path: string) => boolean;
}

interface DualTreeRowProps {
  node: DualTreeNode;
  side: "source" | "destination";
  depth: number;
  getDualChildren: (path: string) => DualTreeNode[] | undefined;
  expandNode: (path: string) => void;
  isLoadingPath: (path: string) => boolean;
  getError: (path: string, side: "source" | "destination") => SideFetchError | null;
  hasMoreChildren: (path: string) => boolean;
  loadMoreChildren: (path: string) => void;
  selectedPath: string | null;
  onSelect: (node: DualTreeNode) => void;
  expandedPaths: Set<string>;
  onToggleExpand: (path: string) => void;
  existingPaths?: string[];
  onAdd?: (node: DualTreeNode) => void;
  addActionLabel: string;
  addedLabel: string;
  selectionApi?: TreeSelectionApi;
  /** Show the template name after every item name (user setting). */
  showTemplateNames: boolean;
  /** Source pane only: the row that holds the tree's single tab stop. */
  activePath?: string | null;
  onRowFocus?: (path: string) => void;
}

function DualTreeRow({
  node,
  side,
  depth,
  getDualChildren,
  expandNode,
  isLoadingPath,
  getError,
  hasMoreChildren,
  loadMoreChildren,
  selectedPath,
  onSelect,
  expandedPaths,
  onToggleExpand,
  existingPaths = [],
  onAdd,
  addActionLabel,
  addedLabel,
  selectionApi,
  showTemplateNames,
  activePath = null,
  onRowFocus,
}: DualTreeRowProps) {
  const isInteractive = side === "source";
  const isActive = isInteractive && activePath === node.path;
  const isExpanded = expandedPaths.has(node.path);
  // Each pane shows its own environment's icon and template.
  const icon = useSitecoreIcon(side === "destination" ? node.destIcon : node.icon);
  const templateName = (side === "destination" ? node.destTemplate : node.template)?.name;
  const children = getDualChildren(node.path);
  const isLoading = isLoadingPath(node.path);
  const nodeError = getError(node.path, side);
  const isSelected = selectedPath === node.path;
  const isAlreadyAdded = side === "source" && existingPaths.includes(node.path);
  const sourceApi = side === "source" ? selectionApi : undefined;
  const childGroup = sourceApi?.getChildGroup(node.path) ?? null;
  const membership = sourceApi?.getChildGroupMembership(node.path) ?? null;
  const isExcluded = membership?.excluded ?? false;

  // Ghost: item doesn't exist on this side
  const isGhost =
    side === "source" ? !node.existsInSource : !node.existsInDestination;

  // The template name stands in for a missing icon, or is shown on every row
  // when the user turns the setting on.
  const showTemplateName =
    !!templateName && !isGhost && (showTemplateNames || icon.unavailable);

  // Not selectable if it's a ghost on the source side (can't transfer what doesn't exist in source)
  const isSelectable = side === "source" ? node.existsInSource : false;

  function toggle() {
    if (!node.hasChildren) return;
    const next = !isExpanded;
    onToggleExpand(node.path);
    // Re-fetch on expand if we've never loaded this path, or if the last
    // attempt errored on this side — collapsing and re-expanding a row is a
    // natural, discoverable way to retry, not just the error icon's onClick.
    if (next && (children === undefined || nodeError)) {
      expandNode(node.path);
    }
  }

  function handleToggle(e: React.MouseEvent) {
    e.stopPropagation();
    toggle();
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    // Keys typed on the row's own buttons keep their native behaviour.
    if (e.target !== e.currentTarget) return;
    const row = e.currentTarget;
    switch (e.key) {
      case "ArrowDown":
        focusSibling(row, 1);
        break;
      case "ArrowUp":
        focusSibling(row, -1);
        break;
      case "Home":
        focusSibling(row, "first");
        break;
      case "End":
        focusSibling(row, "last");
        break;
      case "ArrowRight":
        if (!node.hasChildren) return;
        if (isExpanded) focusSibling(row, 1);
        else toggle();
        break;
      case "ArrowLeft":
        if (node.hasChildren && isExpanded) toggle();
        else focusPath(row, parentPathOf(node.path));
        break;
      case "Enter":
      case " ":
        handleSelect();
        break;
      case "a":
      case "A":
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        if (canAdd) onAdd?.(node);
        else if (membership) {
          sourceApi?.onToggleChildExclusion(membership.parentPath, node.path);
        }
        break;
      default:
        return;
    }
    e.preventDefault();
  }

  function handleSelect() {
    if (isSelectable) onSelect(node);
  }

  function handleAdd(e: React.MouseEvent) {
    e.stopPropagation();
    onAdd?.(node);
  }

  // Source-side children of this node, as currently loaded.
  const sourceChildPaths =
    children?.filter((c) => c.existsInSource).map((c) => c.path) ?? [];
  const canAddAllChildren =
    !!sourceApi &&
    !isGhost &&
    isExpanded &&
    !childGroup &&
    sourceChildPaths.length > 0 &&
    !sourceApi.isAddedWithDescendants(node.path);
  // Adding from a partially loaded list would silently miss the rest.
  const hasUnloadedChildren = hasMoreChildren(node.path);

  function handleAddAllChildren(e: React.MouseEvent) {
    e.stopPropagation();
    if (hasUnloadedChildren) return;
    sourceApi?.onAddAllChildren(node, sourceChildPaths);
  }

  function handleToggleExclusion(e: React.MouseEvent) {
    e.stopPropagation();
    if (membership) {
      sourceApi?.onToggleChildExclusion(membership.parentPath, node.path);
    }
  }

  const canAdd =
    !!onAdd && side === "source" && !isGhost && !isAlreadyAdded && !membership;

  // Row actions take no width until they show: reserving it cut off the names
  // of every row in a narrow pane. The row height is fixed and the template
  // name is right-aligned, so revealing them only shortens the name. They show
  // on hover, while the row
  // (or one of its buttons) has keyboard focus, and permanently on the row
  // being previewed, so the next step is visible without hunting for it.
  // Only the active row's actions are in the tab order.
  const hoverActionClass = cn(
    "shrink-0 h-6 px-2 text-xs",
    isSelected
      ? "inline-flex"
      : "hidden group-hover:inline-flex group-focus-within:inline-flex",
  );
  const actionTabIndex = isActive ? 0 : -1;

  // One spoken summary per row: the name plus every state the row shows
  // visually (ghost, modified, added, excluded).
  const rowLabel = [
    node.name,
    isGhost &&
      (side === "source" ? "not in source" : "not in destination"),
    !isGhost && !node.existsInDestination && "not in destination",
    node.isDifferent && !isGhost && "modified in destination",
    isAlreadyAdded && addedLabel.toLowerCase(),
    isExcluded && "excluded",
    childGroup && `${childGroup.included} of ${childGroup.total} children added`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <>
      <div
        role={isInteractive ? "treeitem" : undefined}
        aria-selected={isInteractive ? isSelected : undefined}
        aria-expanded={
          isInteractive && node.hasChildren ? isExpanded : undefined
        }
        aria-level={isInteractive ? depth + 1 : undefined}
        aria-label={isInteractive ? rowLabel : undefined}
        data-tree-row={isInteractive ? "" : undefined}
        data-tree-path={isInteractive ? node.path : undefined}
        tabIndex={isInteractive ? (isActive ? 0 : -1) : undefined}
        onFocus={
          isInteractive
            ? (e) => {
                if (e.target === e.currentTarget) onRowFocus?.(node.path);
              }
            : undefined
        }
        onKeyDown={isInteractive ? handleKeyDown : undefined}
        onClick={handleSelect}
        title={
          isGhost
            ? side === "destination"
              ? "This item does not exist in the destination environment"
              : "This item does not exist in the source environment"
            : node.isDifferent
            ? [
                `Item differs between environments`,
                `Source:      updated ${node.sourceUpdated ?? "unknown"} by ${node.sourceUpdatedBy ?? "unknown"} · rev ${node.sourceRevision ?? "unknown"}`,
                `Destination: updated ${node.destUpdated ?? "unknown"} by ${node.destUpdatedBy ?? "unknown"} · rev ${node.destRevision ?? "unknown"}`,
              ].join("\n")
            : undefined
        }
        className={cn(
          // Fixed height (not content-driven) so source rows — which always mount
          // the Add-to-Transfer button, even invisibly — stay exactly as tall as
          // destination rows. Otherwise the two panes drift out of sync going down.
          "group flex h-8 items-center gap-1.5 px-2 rounded-md select-none text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
          // Ghost styling
          isGhost && "opacity-50 italic cursor-default",
          isGhost && "border-l-2 border-dashed border-muted-foreground/30 ml-0.5",
          // Selectable / selected
          !isGhost && side === "source" && isSelected && "bg-primary/10 text-primary cursor-pointer",
          !isGhost && side === "source" && !isSelected && "hover:bg-muted/60 cursor-pointer",
          !isGhost && side === "destination" && "cursor-default hover:bg-muted/30",
          // Modified indicator background
          node.isDifferent && !isGhost && "bg-amber-50 dark:bg-amber-900/10"
        )}
        style={{ paddingLeft: `${8 + depth * 16}px` }}
      >
        {/* Expand chevron / loading — only on source side (shared state) */}
        {side === "source" ? (
          // Mouse target only: the keyboard expands with ←/→ on the row, so
          // the chevron stays out of the tab order.
          <button
            type="button"
            tabIndex={-1}
            onClick={handleToggle}
            disabled={!node.hasChildren}
            aria-label={
              node.hasChildren
                ? `${isExpanded ? "Collapse" : "Expand"} ${node.name}`
                : undefined
            }
            aria-hidden={node.hasChildren ? undefined : true}
            className={cn(
              "shrink-0 size-4 flex items-center justify-center rounded transition-colors",
              node.hasChildren
                ? "hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
                : "cursor-default opacity-0 pointer-events-none"
            )}
          >
            {isLoading ? (
              <Spinner className="size-3" />
            ) : (
              <ChevronRight
                className={cn("size-3.5 transition-transform", isExpanded && "rotate-90")}
              />
            )}
          </button>
        ) : (
          // Destination side: show loading or spacer to keep alignment
          <span className="shrink-0 size-4 flex items-center justify-center">
            {isLoading ? (
              <Spinner className="size-3" />
            ) : (
              <span
                className={cn(
                  "size-3.5",
                  node.hasChildren ? "opacity-0" : "opacity-0"
                )}
              />
            )}
          </span>
        )}

        {/* Icon — ghost uses CloudOff, otherwise the Sitecore icon over a lucide
            glyph. The glyph stays until the image has actually loaded, so a
            failed icon never flashes as a broken image. The image is
            transparent (not display:none) while loading so lazy loading still
            triggers. */}
        <span
          className={cn(
            "relative flex size-4 shrink-0",
            isGhost ? "text-muted-foreground/50" : "text-muted-foreground"
          )}
        >
          {isGhost ? (
            <CloudOff className="size-4" />
          ) : (
            <>
              {!icon.loaded &&
                (node.hasChildren ? (
                  isExpanded ? (
                    <FolderOpen className="size-4" />
                  ) : (
                    <Folder className="size-4" />
                  )
                ) : (
                  <File className="size-4" />
                ))}
              {icon.src && (
                <img
                  // New element per URL, so a late event from a previous
                  // src can't be attributed to this one.
                  key={icon.src}
                  src={icon.src}
                  width={16}
                  height={16}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className={cn(
                    "absolute inset-0 size-4 object-contain",
                    !icon.loaded && "opacity-0"
                  )}
                  onLoad={icon.onLoad}
                  onError={icon.onError}
                />
              )}
            </>
          )}
        </span>

        {/* Name */}
        <span
          className={cn(
            "flex-1 truncate font-medium",
            isGhost && "text-muted-foreground/60",
            isExcluded && "line-through text-muted-foreground",
          )}
        >
          {node.name}
        </span>

        {/* Group-member toggle: exclude an included child, or restore an
            excluded one. Replaces the per-item Add button for these rows. */}
        {membership && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className={cn(hoverActionClass, "px-1.5")}
                tabIndex={actionTabIndex}
                onClick={handleToggleExclusion}
                aria-label={isExcluded ? "Include this item" : "Exclude this item"}
              >
                {isExcluded ? <Undo2 className="size-3.5" /> : <X className="size-3.5" />}
                {isExcluded ? "Include" : "Exclude"}
              </Button>
            </TooltipTrigger>
            <TooltipContent>
              {isExcluded
                ? "Include this item with the rest of its siblings"
                : "Leave this item out of the group"}
            </TooltipContent>
          </Tooltip>
        )}

        {/* Already-added indicator (source side only) */}
        {isAlreadyAdded && (
          <Check
            className="shrink-0 size-3.5 text-primary"
            aria-label={addedLabel}
          />
        )}

        {/* Excluded-from-group indicator */}
        {isExcluded && (
          <X
            className="shrink-0 size-3.5 text-muted-foreground"
            aria-label="Excluded"
          />
        )}

        {/* Children-group summary on the parent row */}
        {childGroup && (
          <Badge colorScheme="primary" size="sm" className="shrink-0">
            {childGroup.included} of {childGroup.total} children
          </Badge>
        )}

        {/* Add all children — on expanded folders whose children are loaded */}
        {canAddAllChildren && (
          <Tooltip>
            <TooltipTrigger asChild>
              {/* Wrapper keeps the tooltip working while the button is disabled */}
              <span className={cn(hoverActionClass, "h-auto px-0")}>
                <Button
                  variant="outline"
                  size="sm"
                  className="h-6 px-2 text-xs"
                  tabIndex={actionTabIndex}
                  disabled={hasUnloadedChildren}
                  onClick={handleAddAllChildren}
                >
                  {/* The label stays whole at every size ("Add all" alone
                      doesn't say all of what); the icon gives way instead. */}
                  <ListPlus className="hidden size-3.5 @lg/pane:block" />
                  Add all children
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>
              {hasUnloadedChildren
                ? 'Load all children first (use "Load more" below)'
                : `Add the ${sourceChildPaths.length} items directly under ${node.name}, without ${node.name} itself`}
            </TooltipContent>
          </Tooltip>
        )}

        {/* Add action — source side only; see hoverActionClass for when it shows. */}
        {canAdd && (
          <Button
            variant="outline"
            size="sm"
            // At phone width an open folder only has room for "Add all
            // children"; collapsing it brings this button back.
            className={cn(
              hoverActionClass,
              canAddAllChildren && "@max-2xs/pane:hidden!",
            )}
            tabIndex={actionTabIndex}
            aria-keyshortcuts="A"
            onClick={handleAdd}
            aria-label={addActionLabel}
          >
            <span className="@lg/pane:hidden">Add</span>
            <span className="hidden @lg/pane:inline">{addActionLabel}</span>
          </Button>
        )}

        {/* Modified indicator */}
        {node.isDifferent && !isGhost && (
          <span className="shrink-0 size-2 rounded-full bg-amber-400 dark:bg-amber-500" aria-label="Modified" />
        )}

        {/* Children-fetch error for this side — an icon, not a block, so it never
            adds row height (which would break the source/destination row sync). */}
        {nodeError && isExpanded && (
          <ChildrenFetchErrorIndicator
            error={nodeError}
            onRetry={() => expandNode(node.path)}
          />
        )}

        {/* Template name — always last and right-aligned, so it lines up
            across rows and panes no matter which (possibly invisible) actions
            and indicators a row has before it. */}
        {showTemplateName && (
          <span
            className={cn(
              "hidden min-w-0 max-w-[40%] shrink truncate text-right text-xs text-muted-foreground @2xs/pane:block",
              // In a narrow pane the row's actions borrow this space.
              (canAdd || canAddAllChildren || membership) &&
                (isSelected
                  ? "@2xs/pane:hidden @lg/pane:block"
                  : "@2xs/pane:group-hover:hidden @2xs/pane:group-focus-within:hidden @lg/pane:group-hover:block @lg/pane:group-focus-within:block"),
            )}
            title={`Template: ${templateName}`}
          >
            <span className="sr-only">, template </span>
            {templateName}
          </span>
        )}
      </div>

      {/* Children — suppressed on a hard error for this side; the error+retry
          line above already covers that state, and the merged list would
          otherwise misleadingly show only the other side's (ghosted) items. */}
      {nodeError?.kind !== "hard" && isExpanded && children && children.length > 0 && (
        <>
          {children.map((child) => (
            <DualTreeRow
              key={child.itemId}
              node={child}
              side={side}
              depth={depth + 1}
              getDualChildren={getDualChildren}
              expandNode={expandNode}
              isLoadingPath={isLoadingPath}
              getError={getError}
              hasMoreChildren={hasMoreChildren}
              loadMoreChildren={loadMoreChildren}
              selectedPath={selectedPath}
              onSelect={onSelect}
              expandedPaths={expandedPaths}
              onToggleExpand={onToggleExpand}
              existingPaths={existingPaths}
              onAdd={onAdd}
              addActionLabel={addActionLabel}
              addedLabel={addedLabel}
              selectionApi={selectionApi}
              showTemplateNames={showTemplateNames}
              activePath={activePath}
              onRowFocus={onRowFocus}
            />
          ))}
        </>
      )}

      {nodeError?.kind !== "hard" && isExpanded && children && children.length === 0 && (
        <div
          className="text-xs text-muted-foreground px-2 py-1 italic"
          style={{ paddingLeft: `${8 + (depth + 1) * 16}px` }}
        >
          No children
        </div>
      )}

      {nodeError?.kind !== "hard" && isExpanded && children && hasMoreChildren(node.path) && (
        <LoadMoreRow
          side={side}
          depth={depth + 1}
          isLoading={isLoading}
          onLoadMore={() => loadMoreChildren(node.path)}
        />
      )}
    </>
  );
}

// ── DualTreePane ───────────────────────────────────────────────────────────

export interface DualTreePaneProps {
  side: "source" | "destination";
  rootPath: string;
  getDualChildren: (path: string) => DualTreeNode[] | undefined;
  expandNode: (path: string) => void;
  isLoadingPath: (path: string) => boolean;
  getError: (path: string, side: "source" | "destination") => SideFetchError | null;
  hasMoreChildren: (path: string) => boolean;
  loadMoreChildren: (path: string) => void;
  selectedPath: string | null;
  onSelect: (node: DualTreeNode) => void;
  /** Shared expansion state owned by the parent */
  expandedPaths: Set<string>;
  onToggleExpand: (path: string) => void;
  /** Paths already added to the transfer — shown with a check icon on source side */
  existingPaths?: string[];
  /** Called when the hover "Add to Transfer" button is clicked on a source row */
  onAdd?: (node: DualTreeNode) => void;
  /** Context-specific text for the source-row add action. */
  addActionLabel?: string;
  /** Accessible label for a source row that has already been added. */
  addedLabel?: string;
  /** Group selection hooks ("Add all children", exclude/include). Source pane only. */
  selectionApi?: TreeSelectionApi;
  /** Accessible name of the tree (source pane only). */
  ariaLabel?: string;
}

export function DualTreePane({
  side,
  rootPath,
  getDualChildren,
  expandNode,
  isLoadingPath,
  getError,
  hasMoreChildren,
  loadMoreChildren,
  selectedPath,
  onSelect,
  expandedPaths,
  onToggleExpand,
  existingPaths = [],
  onAdd,
  addActionLabel = "Add to Transfer",
  addedLabel = "Added to transfer",
  selectionApi,
  ariaLabel,
}: DualTreePaneProps) {
  const [showTemplateNames] = useShowTemplateNames();

  const isInteractive = side === "source";
  // Last row the keyboard (or a click) landed on. Falls back to the preview
  // selection, then the first row, whenever that row is no longer rendered,
  // so the tree always keeps exactly one tab stop.
  const [focusedPath, setFocusedPath] = useState<string | null>(null);
  // Trigger initial load of the root on mount
  useEffect(() => {
    expandNode(rootPath);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rootPath]);

  const rootChildren = getDualChildren(rootPath);
  const isLoading = isLoadingPath(rootPath);
  const rootError = getError(rootPath, side);

  if (isLoading && !rootChildren) {
    return (
      <div className="flex items-center gap-2 py-8 justify-center text-muted-foreground text-sm">
        <Spinner className="size-4" />
        <span>Loading tree...</span>
      </div>
    );
  }

  // A hard failure on THIS side takes priority over rendering the merged list —
  // even if rootChildren has entries (from the other side succeeding), showing
  // them here would misleadingly look like "nothing exists on this side" rather
  // than "this side's fetch failed."
  if (rootError?.kind === "hard") {
    return (
      <div className="py-8 text-center text-sm text-danger-fg">
        <p className="font-medium">Failed to load tree</p>
        <p className="text-xs mt-1">{rootError.message}</p>
        <button
          type="button"
          className="mt-2 text-xs underline hover:no-underline"
          onClick={() => expandNode(rootPath)}
        >
          Retry
        </button>
      </div>
    );
  }

  if (!rootChildren || rootChildren.length === 0) {
    return (
      <div>
        {/* Root-level partial error — no parent row exists at the root to
            attach this to, so it's rendered inline above the (possibly
            empty) list instead of being silently dropped. */}
        {rootError?.kind === "partial" && (
          <div className="flex items-center gap-1.5 px-2 py-1">
            <ChildrenFetchErrorIndicator
              error={rootError}
              onRetry={() => expandNode(rootPath)}
            />
          </div>
        )}
        <div className="py-8 text-center text-sm text-muted-foreground">
          No items found
        </div>
        {hasMoreChildren(rootPath) && (
          <LoadMoreRow
            side={side}
            depth={0}
            isLoading={isLoading}
            onLoadMore={() => loadMoreChildren(rootPath)}
          />
        )}
      </div>
    );
  }

  const isRendered = (path: string | null): path is string =>
    !!path &&
    path.startsWith(`${rootPath}/`) &&
    isPathVisible(path, rootPath, expandedPaths);
  const activePath = !isInteractive
    ? null
    : isRendered(focusedPath)
      ? focusedPath
      : isRendered(selectedPath)
        ? selectedPath
        : rootChildren[0].path;

  return (
    <div
      role={isInteractive ? "tree" : undefined}
      aria-label={isInteractive ? ariaLabel : undefined}
      className="space-y-0.5"
    >
      {rootError?.kind === "partial" && (
        <div className="flex items-center gap-1.5 px-2 py-1">
          <ChildrenFetchErrorIndicator
            error={rootError}
            onRetry={() => expandNode(rootPath)}
          />
        </div>
      )}
      {rootChildren.map((node) => (
        <DualTreeRow
          key={node.path}
          node={node}
          side={side}
          depth={0}
          getDualChildren={getDualChildren}
          expandNode={expandNode}
          isLoadingPath={isLoadingPath}
          getError={getError}
          hasMoreChildren={hasMoreChildren}
          loadMoreChildren={loadMoreChildren}
          selectedPath={selectedPath}
          onSelect={onSelect}
          expandedPaths={expandedPaths}
          onToggleExpand={onToggleExpand}
          existingPaths={existingPaths}
          onAdd={onAdd}
          addActionLabel={addActionLabel}
          addedLabel={addedLabel}
          selectionApi={selectionApi}
          showTemplateNames={showTemplateNames}
          activePath={activePath}
          onRowFocus={setFocusedPath}
        />
      ))}
      {hasMoreChildren(rootPath) && (
        <LoadMoreRow
          side={side}
          depth={0}
          isLoading={isLoading}
          onLoadMore={() => loadMoreChildren(rootPath)}
        />
      )}
    </div>
  );
}
