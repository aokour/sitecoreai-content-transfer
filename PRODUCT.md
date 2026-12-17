# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

A mixed audience, all working inside the SitecoreAI portal:

- **Sitecore developers** moving content between dev, QA and production environments, or to and from a local Docker instance while building.
- **Content admins and authors**, who are less technical, promoting content or taking a backup before a risky change.
- **Agency delivery teams** (Americaneagle.com and partners) running migrations and environment syncs for clients.
- **Client IT / ops teams** running their own backups and restores.

The job in every case: move a chosen set of Sitecore items from one place to another, or keep a copy of them, without breaking the destination.

## Product Purpose

Content Transfer is a Sitecore Marketplace app that moves content between SitecoreAI environments through the Sitecore Content Transfer API. It has three workflows, all started from the Dashboard:

1. **Transfer**: a live run from a source environment to a destination environment.
2. **Backup**: from a source environment to a ZIP archive the user downloads.
3. **Restore**: from a ZIP archive into a destination environment.

Success means the user knows exactly what will be written where before the run starts, the run finishes, and the destination ends up as they expected.

## Positioning

- Everything runs in the browser, inside the portal iframe. There is no backend and no database, so content never passes through a third-party server.
- A side-by-side source/destination tree shows, item by item, what exists on each side and what differs, before anything is moved.
- Backups are portable archives that keep the original chunks byte for byte, so they can be restored into any environment later. The archive also warns when it is being restored into the environment it came from.
- One run can mix connection types, for example a cloud source and a local Docker destination. This is behind a feature flag.

## Operating Context

- The app is embedded in the SitecoreAI portal as a Marketplace app and talks to environments through the Marketplace SDK's PostMessage bridge. Local Docker instances are reached by direct `fetch()` with a bearer token the user pastes in.
- Each workflow is a four-step wizard: environments or archive → items → review → progress. Runs can take minutes (status is polled for up to about 6 minutes). Progress lives only on that page; no run history is kept.
- Users pick a scope (item only, or item and descendants) and a merge strategy. They can select a folder's direct children and exclude some of them.

## Capabilities and Constraints

- Sitecore terminology is used as-is: environment, item, path, descendants, merge strategy, chunk, media vs. content.
- Destructive runs (writing into a destination) must always be clearly confirmed. Experts still need a fast path; the review step is where the two needs meet.
- Restore's import phase cannot be cancelled. Its upload phase can.
- Local Docker support is off by default (`NEXT_PUBLIC_ENABLE_LOCAL_DOCKER`). Its consume/start call has not yet been verified end to end against a real container.
- localStorage is used only for the list of registered Docker environments.

## Brand Commitments

- This is a **public Sitecore Marketplace app**, available to any SitecoreAI customer. It should feel at home in the SitecoreAI portal.
- **Americaneagle.com** is credited as the maker (`components/app-brand.tsx`, `components/AeLogo*.tsx`).
- The app mark (`ContentTransferMark`, kept in sync with `app/icon.svg`) shows the SitecoreAI mark twice, muted for the source and in full colour for the destination, with transfer chevrons between them.
- The app has its own privacy and terms pages (`app/privacy/`, `app/terms/`).

## Evidence on Hand

- The real product workflows, copy and UI are in the codebase.
- There are no testimonials, customer names, usage metrics or benchmarks. Do not make any up.

## Product Principles

1. **Show before you write.** Make the source, destination, scope and any overwrite visible before a run starts.
2. **Fast for experts, safe for everyone.** Keep the common path short, but never let a destructive action pass without a clear confirmation.
3. **Say what happened.** Report each phase, any failure and the final outcome in plain terms. A run should never end in an ambiguous state.
4. **Belong in the portal.** This is an Operate tool inside SitecoreAI. Familiar patterns and Sitecore vocabulary come before expression.
5. **The user's content stays with the user.** Everything is processed in the browser; keep that promise visible and never undermine it.
