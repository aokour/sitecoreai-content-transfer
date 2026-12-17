import { LOCAL_DOCKER_ENABLED } from "@/lib/feature-flags";

// ─── Types ───────────────────────────────────────────────────────────────────

// Scope values supported by the SDK (no "DescendantsOnly")
export type TransferScope = "SingleItem" | "ItemAndDescendants";

// MergeStrategy values supported by the SDK
export type MergeStrategy =
  | "OverrideExistingItem"
  | "KeepExistingItem"
  | "LatestWin"
  | "OverrideExistingTree";

export type TransferPhase =
  | "idle"
  | "creating"
  | "preparing"
  | "transferring"
  | "importing"
  // Backup-only: pulling chunks from the source and writing them to the archive.
  | "downloading"
  | "archiving"
  // Restore-only: reading chunks back out of the archive.
  | "reading"
  | "completed"
  | "failed"
  // The user stopped the run at a safe point; nothing was imported.
  | "cancelled"
  // Every package was handed to the destination's importer, but the app
  // stopped watching before the importer reported back. The content may still
  // arrive; this is deliberately not "failed".
  | "unconfirmed";

export interface DataTreeItem {
  itemPath: string;
  scope: TransferScope;
  mergeStrategy: MergeStrategy;
}

/**
 * What the user picked in the item selector. The Content Transfer API has no
 * notion of exclusions, so a "children" group (every direct child of a folder,
 * minus the ones the user unticked) only exists in the UI; it is expanded into
 * one DataTreeItem per included child by compileDataTrees() when the
 * transfer/backup config is built. The parent folder itself is never included.
 */
export type ItemSelection =
  | ({ kind: "item" } & DataTreeItem)
  | {
      kind: "children";
      parentPath: string;
      /** Snapshot of the parent's source-side children at the time of adding. */
      childPaths: string[];
      excludedPaths: string[];
      /** Applied to each included child. */
      scope: TransferScope;
      mergeStrategy: MergeStrategy;
    };

export type ChildrenSelection = Extract<ItemSelection, { kind: "children" }>;

/** The children of a group that are still included. */
export function getIncludedChildPaths(group: ChildrenSelection): string[] {
  const excluded = new Set(group.excludedPaths);
  return group.childPaths.filter((p) => !excluded.has(p));
}

/** Flattens UI selections into the DataTreeItem[] the API accepts. Duplicate
 *  paths are dropped (first occurrence wins). */
export function compileDataTrees(selections: ItemSelection[]): DataTreeItem[] {
  const seen = new Set<string>();
  const out: DataTreeItem[] = [];
  const push = (item: DataTreeItem) => {
    if (seen.has(item.itemPath)) return;
    seen.add(item.itemPath);
    out.push(item);
  };
  for (const sel of selections) {
    if (sel.kind === "item") {
      push({ itemPath: sel.itemPath, scope: sel.scope, mergeStrategy: sel.mergeStrategy });
    } else {
      for (const path of getIncludedChildPaths(sel)) {
        push({ itemPath: path, scope: sel.scope, mergeStrategy: sel.mergeStrategy });
      }
    }
  }
  return out;
}

/** Stable key / display path for a selection. */
export function getSelectionPath(sel: ItemSelection): string {
  return sel.kind === "item" ? sel.itemPath : sel.parentPath;
}

export interface TransferConfig {
  transferId: string;
  label: string;
  sourceContextId: string;
  destinationContextId: string;
  sourceTenantName: string;
  destinationTenantName: string;
  dataTrees: DataTreeItem[];
}

export interface ChunkSetMetadata {
  ChunkSetId: string;
  ChunkCount: number;
  TotalItemCount: number;
}

export interface ContentTransferStatus {
  State: string;
  ChunkSetsMetadata: ChunkSetMetadata[];
}

/**
 * Actual runtime shape of the GetBlobState response.
 * Note: the SDK-generated types have { status, details } but the real API
 * returns { BlobState, Error, Actions, ConsumedName }.
 */
export interface BlobStateResponse {
  BlobState?: string;
  Error?: string | null;
  ConsumedName?: string | null;
  Actions?: Record<string, unknown>;
}

export interface ResourceAccessEntry {
  resourceId: string;
  tenantId: string;
  /** Preferred display label — present in real responses */
  tenantDisplayName?: string | null;
  /** Legacy field — often null in real responses; use tenantDisplayName instead */
  tenantName?: string | null;
  context: {
    live: string;
    preview: string;
  };
}

/**
 * A locally-registered Docker/on-prem SitecoreAI instance, reached via direct
 * REST/GraphQL calls instead of the Marketplace SDK's PostMessage bridge
 * (which only knows how to route to environments registered in
 * `appContext.resourceAccess` — a local container has no such registration).
 * Persisted client-side only; see `lib/environment-client/local-docker-storage.ts`.
 */
export interface LocalDockerEnvironmentEntry {
  kind: "local-docker";
  /** Generated on creation (crypto.randomUUID()) — this entry's stable id. */
  id: string;
  displayName: string;
  /** e.g. "https://xmcloudcm.localhost" — no trailing slash. */
  baseUrl: string;
  /**
   * Pasted bearer token, obtained out-of-band via the Sitecore CLI login
   * flow. Bearer token is the only supported auth mode for a Docker
   * environment — there's no automatable client-credentials exchange without
   * a backend to run the CLI from, so this is always a manual paste.
   */
  token?: string;
}

/** A real SitecoreAI environment reached through the Marketplace SDK bridge. */
export type MarketplaceEnvironmentEntry = ResourceAccessEntry & {
  kind: "marketplace";
};

export type EnvironmentEntry =
  | MarketplaceEnvironmentEntry
  | LocalDockerEnvironmentEntry;

/** Stable identifier for an environment, usable as a Select value / lookup key
 *  regardless of which kind it is. */
export function getEnvironmentId(entry: EnvironmentEntry): string {
  return entry.kind === "marketplace" ? entry.context.preview : entry.id;
}

/** Looks up an environment by its getEnvironmentId() value. */
export function findEnvironmentById(
  environments: EnvironmentEntry[],
  id: string | null | undefined,
): EnvironmentEntry | undefined {
  if (!id) return undefined;
  return environments.find((e) => getEnvironmentId(e) === id);
}

/**
 * A stable "which distinct environment is this" identifier used to detect a
 * same-environment round trip (e.g. backing up from and restoring into the
 * same place) — the Marketplace tenant id for real environments, or the
 * local entry's own id for a Docker instance (which has no tenant concept).
 */
export function getEnvironmentTenantId(entry: EnvironmentEntry): string {
  return entry.kind === "marketplace" ? entry.tenantId : entry.id;
}

/**
 * Whether an environment can be picked as a transfer/restore *destination*.
 * Local Docker environments can only when the feature is enabled — see
 * LOCAL_DOCKER_ENABLED.
 */
export function canBeDestination(entry: EnvironmentEntry): boolean {
  return entry.kind === "marketplace" || LOCAL_DOCKER_ENABLED;
}

/** Returns the best available human-readable label for an environment entry */
export function getEnvironmentLabel(entry: EnvironmentEntry): string {
  if (entry.kind === "local-docker") return entry.displayName;
  return entry.tenantDisplayName || entry.tenantName || entry.tenantId;
}

// ─── Constants ────────────────────────────────────────────────────────────────

export const SCOPE_OPTIONS: { value: TransferScope; label: string; description: string }[] = [
  {
    value: "SingleItem",
    label: "Single Item",
    description: "Transfer only the selected item, no children",
  },
  {
    value: "ItemAndDescendants",
    label: "Item & Descendants",
    description: "Transfer the item and all its children recursively",
  },
];

export const MERGE_STRATEGY_OPTIONS: { value: MergeStrategy; label: string; description: string }[] = [
  {
    value: "OverrideExistingItem",
    label: "Override Existing",
    description: "Overwrite the item if it already exists in the destination",
  },
  {
    value: "KeepExistingItem",
    label: "Keep Existing",
    description: "Leave untouched if the item already exists in the destination",
  },
  {
    value: "OverrideExistingTree",
    label: "Override Tree",
    description:
      "Replace the whole tree rooted at this item. Items in the destination that aren't in the source are deleted.",
  },
];

/** The same strategies described for a backup, which has no destination
 *  yet: the choice is saved in the archive and applied when it is restored. */
const BACKUP_STRATEGY_DESCRIPTIONS: Record<MergeStrategy, string> = {
  OverrideExistingItem:
    "When restored, overwrites items that already exist in the destination",
  KeepExistingItem:
    "When restored, leaves items that already exist in the destination untouched",
  LatestWin:
    "When restored, keeps whichever copy of each item was changed most recently",
  OverrideExistingTree:
    "When restored, replaces the whole tree. Items in the destination that aren't in the backup are deleted.",
};

export function strategyDescription(
  strategy: MergeStrategy,
  mode: "transfer" | "backup" = "transfer",
): string {
  if (mode === "backup") return BACKUP_STRATEGY_DESCRIPTIONS[strategy];
  return (
    MERGE_STRATEGY_OPTIONS.find((o) => o.value === strategy)?.description ?? ""
  );
}

/** Strategies that can delete content in the destination, not just add or
 *  overwrite it. These always get danger styling and an explicit
 *  acknowledgement before a run starts. */
export function isDestructiveStrategy(strategy: MergeStrategy): boolean {
  return strategy === "OverrideExistingTree";
}

export const TRANSFER_PHASE_LABELS: Record<TransferPhase, string> = {
  idle: "Not started",
  // Shared by transfer, backup and restore, so kept free of flow-specific
  // nouns and of implementation terms like "chunks".
  creating: "Starting…",
  preparing: "Packaging content…",
  transferring: "Sending content…",
  importing: "Importing into the destination…",
  downloading: "Downloading content…",
  archiving: "Writing archive…",
  reading: "Reading archive…",
  completed: "Completed",
  failed: "Failed",
  cancelled: "Cancelled",
  unconfirmed: "Import still running",
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Returns true if the given Sitecore item path is under the Media Library. */
export function isMediaPath(itemPath: string): boolean {
  return itemPath.toLowerCase().startsWith("/sitecore/media library");
}

/** Phases where work is in flight, across transfer, backup and restore. */
export const ACTIVE_PHASES: TransferPhase[] = [
  "creating",
  "preparing",
  "transferring",
  "importing",
  "downloading",
  "archiving",
  "reading",
];

export function isActivePhase(phase: TransferPhase): boolean {
  return ACTIVE_PHASES.includes(phase);
}

export function generateTransferId(): string {
  return crypto.randomUUID();
}
