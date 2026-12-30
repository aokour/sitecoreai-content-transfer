# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev             # Start dev server (plain `next dev`, http://localhost:3000)
npm run build           # Production build
npm run start           # Start production server
npm run lint            # Run ESLint
npm run verify:archive  # Round-trip check of the backup archive format (scripts/verify-backup-archive.ts)
npm run icons:extract   # Unpack assets/sitecore-icons-16x16.zip into public/sitecore-icons/ (also runs automatically before dev/build, skipped if unchanged)
```

> `@/*` resolves to the repo root (tsconfig path alias). Build-time flags live in `.env.local` (git-ignored) — see Feature Flags.

## Architecture

A **Next.js 16 app-router** Sitecore Marketplace app (runs inside the SitecoreAI portal iframe) for moving content between SitecoreAI environments via the **Content Transfer API**. All orchestration runs **entirely in the browser** — no backend, no database. (`app/api/**` exists only as empty, git-untracked scaffolding directories — no `route.ts` files.)

Three workflows, all launched from the **Dashboard** (`app/(marketplace)/page.tsx`):

1. **Transfer** — source environment → destination environment, live
2. **Backup** — source environment → downloadable ZIP archive
3. **Restore** — ZIP archive → destination environment

### Routes

- `app/(marketplace)/` — route group wrapped in `MarketplaceProvider` (SDK handshake) by its `layout.tsx`:
  - `page.tsx` — Dashboard
  - `transfer/new/` → `components/content-transfer/transfer-wizard.tsx`
  - `backup/new/` → `backup-wizard.tsx`
  - `restore/new/` → `restore-wizard.tsx`
- `app/diagnostics/download/` and `app/diagnostics/local-docker/` — standalone pages **outside** the marketplace group (no SDK handshake) so they can be opened directly in the Marketplace iframe to test, respectively, whether a backup can reach disk and whether a direct `fetch()` to a local Docker instance clears CORS.
- `app/privacy/`, `app/terms/` — static pages.

### Wizards

Each wizard is a single page driven by `currentStep`, rendered through the shared `wizard-shell.tsx`. Transfer (0-3):
0. **Environments** — select source and destination
1. **Items** — pick item paths via the dual tree, scope (item only vs. item + descendants), and merge strategy
2. **Review** — confirm configuration
3. **Progress** — kicks off the run on entry and polls to completion/failure in place

Backup and restore follow the same shape (progress at step 3). No history is persisted — leaving the progress step abandons that run's state.

### Environment Client Layer (`lib/environment-client/`)

`EnvironmentClient` (`types.ts`) abstracts "however we talk to one environment": a `graphql()` method plus a `ContentTransferTransport` (create transfer, status, get/save chunk, complete chunk set, consume file, blob state, delete). Each instance is bound to exactly one side (source XOR destination), so one run can mix transport kinds (e.g. cloud source → local Docker destination).

- `marketplace-client.ts` — via the Marketplace SDK PostMessage bridge
- `local-docker-client.ts` — direct browser `fetch()` to a local Docker instance; auth is a bearer token pasted by the user (`docker-auth.ts`). Note: its "start transfer"/consume call is not yet verified end-to-end against a real container.
- `local-docker-storage.ts` — localStorage CRUD for registered Docker environments (the only other localStorage uses are the tree's "Show template names" preference, `hooks/use-show-template-names.ts`, and which first-run tips have been seen, `hooks/use-first-run-tip.ts`); dispatches a custom in-tab change event since the native `storage` event only fires in other tabs
- `resolve.ts` — `resolveEnvironmentClient(entry, sdkClient)` is the single dispatch point on `entry.kind`

Transports only report the outcome of a single attempt. **All retry, backoff, polling and error-message logic lives in `lib/content-transfer-primitives.ts`**, shared by transfer, backup and restore (poll every 3s, max 120 attempts = 6 min; chunk get/save retried 3× with exponential backoff from 2s).

### Binary Chunks — Critical

Chunks are passed as `Blob` objects (not `ArrayBuffer`) and **must be forwarded 1:1** between `getChunk` and `saveChunk` — never re-slice, wrap or re-encode them. Chunk size is decided by the source's packaging; the first chunk of a set carries a header, media chunks are compressed, content chunks are encrypted. Media vs. content are separate sub-transfers and `isMedia` must be passed to `saveChunk`.

### Backup Archive (`lib/backup-archive.ts`)

ZIP (via `@zip.js/zip.js`, every entry STORED, web workers disabled for the iframe) containing `manifest.json` (`BackupManifest`, `BACKUP_FORMAT_VERSION`) plus one entry per raw chunk. The manifest preserves the media/content split, original transfer ids and data trees, and the source tenant id (used to warn on restoring into the origin). Saving prefers `showSaveFilePicker` with fallbacks (`SAVE_STRATEGY_LABELS`). Since archive payloads are opaque, the restore preview (`use-restore-preview.ts`) is built from the manifest plus a live query per root path against the destination. Run `npm run verify:archive` after changing the format.

### Key Hooks (`hooks/`)

- **`use-content-transfer.ts`** — transfer lifecycle: creating → preparing (poll source until packaged) → transferring (chunks source→destination) → importing (poll destination) → completed/failed
- **`use-content-backup.ts`** — creating → preparing → downloading → archiving → completed/failed
- **`use-content-restore.ts`** — reading → transferring (upload chunks; cancellable) → importing (assemble + consume; not cancellable) → completed/failed
- **`use-restore-preview.ts`** — per-root-path destination state for an archive before restoring
- **`use-dual-tree.ts`** — drives the side-by-side source/destination item tree picker. Fetches children from both environments in parallel per path, merging into `DualTreeNode[]` flagged `existsInSource`/`existsInDestination`/`isDifferent` (via `__Revision`/`__Updated`). Paginates 1000 items/page per side with cursors tracked in a ref, only refetching sides with more pages. Distinguishes hard errors (whole side query failed) from partial errors (GraphQL null-propagated a single broken item) per path/side; retry is a manual refetch.
- **Item icons** (`lib/sitecore-icon.ts`, `lib/sitecore-icon-paths.ts`) — each pane uses its own environment's `icon`/`template` (`destIcon`/`destTemplate` on the destination side). The CM's `/-/icon/` handler only serves icons that are already cached or requested by a browser with a CM session, so theme icons are looked up in the copies bundled in `public/sitecore-icons/<set>/16x16/` first, then the CM cache (`/temp/iconcache/`), then `/-/icon/`, then a lucide glyph. Media thumbnails (`/-/media/…`) are used as returned. The template name replaces a missing icon, or shows on every row via the `TemplateNamesToggle` in the tree legend.
  - The icons come from `assets/sitecore-icons-16x16.zip` (committed; ~9.2k PNGs, entries `<set>/16x16/<name>`), produced by running `tools/sitecore-icons/export-sitecore-icons.ps1` in Sitecore PowerShell Extensions on a SitecoreAI CM (manual tool — never run by the app; see `tools/sitecore-icons/README.md`). `scripts/extract-sitecore-icons.ts` unpacks it via the `predev`/`prebuild` hooks into `public/sitecore-icons/`, which is generated and git-ignored — never commit or hand-edit it. To refresh the icons, re-run the export and replace the zip.
- **`use-item-fields.ts`** — fetches all fields for an item from both environments and builds a `FieldComparison[]` diff (flags standard `__`-prefixed fields), powering `item-field-comparison.tsx`
- **`use-environments.ts`** — reads `appContext.resourceAccess` into `ResourceAccessEntry[]`
- **`use-local-docker-environments.ts`** / **`use-docker-connection-status.ts`** — Docker environment registry (React wrapper over localStorage) and a once-per-session connectivity check
- **`use-transfer-status.ts`** — standalone status poller; currently unused (polling is in `content-transfer-primitives.ts`)

### Small screens

Breakpoints are customised in `app/globals.css` (`sm` 480px, `md` 768px, `lg` 992px). The wizard layout classes live in `WIZARD_LAYOUT` (`wizard-shell.tsx`) and are shared with `transfer-wizard.tsx`: full sidebar from `2xl`, compact sidebar from `lg`, sticky top bar below. Item tree rows adapt to their pane, not the window, through the `@container/pane` query.

### Onboarding

First-run help never opens over the page by itself: `dashboard-intro.tsx` (overview modal; the Dashboard's help button opens it the first time and the feature guide after that), `item-picker-guide.tsx` (tips modal behind the **Tips** button in the item tree's legend) and `feature-guide.tsx` (the **How it works** / **Help** sheet, opened at the section matching the current wizard step). Update the guide's copy when a feature's behaviour changes.

### Types and Constants

Shared types (`TransferConfig`, `TransferPhase`, `DataTreeItem`, `EnvironmentEntry` = `MarketplaceEnvironmentEntry | LocalDockerEnvironmentEntry`, etc.) and constants (scope/merge-strategy options, phase labels, `ACTIVE_PHASES`) are in `lib/content-transfer.ts`. `TransferPhase` covers all three workflows (`downloading`/`archiving` are backup-only, `reading` is restore-only).

The item selector works on `ItemSelection[]`, not `DataTreeItem[]`: either a single item, or a `"children"` group (every direct child of a folder, minus `excludedPaths`; the folder itself is never included). The API has no exclusions, so the wizards call `compileDataTrees(selections)` to expand groups into one `DataTreeItem` per included child when building the transfer/backup config.

### Feature Flags (`lib/feature-flags.ts`)

`LOCAL_DOCKER_ENABLED` ← `NEXT_PUBLIC_ENABLE_LOCAL_DOCKER === "true"`, off by default. Inlined at build time — restart the dev server after changing it. Using a Docker instance as a *destination* also requires an Azure Blob Storage connection string configured on that container.

### Sitecore Marketplace SDK

The SDK client and app context are provided via React Context in `components/providers/marketplace.tsx`; access them with `useMarketplaceClient()` and `useAppContext()`. SDK documentation is in `docs/Sitecore_XMC_MARKETPLACE_SDK_GUIDE.md`.

### UI

shadcn/ui components (Radix UI + Tailwind v4) live in `components/ui/`. The style is "new-york". Add new shadcn components with `npx shadcn@latest add <component>`. Workflow components are in `components/content-transfer/` (notably `sitecore-item-tree.tsx` / `sitecore-tree-picker.tsx` for the dual tree, `item-field-comparison.tsx`, `environment-quick-launch.tsx`, `local-environment-settings.tsx`). Branding (Americaneagle.com) is in `components/app-brand.tsx` and `components/AeLogo*.tsx`.
