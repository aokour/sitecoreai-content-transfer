# Sitecore icons — export tool

Manual tooling, **not** part of the app or its build. It produces
`assets/sitecore-icons-16x16.zip`, the committed copy of Sitecore's theme icons
that the item trees show (see `lib/sitecore-icon.ts`).

## Why the icons are bundled

Sitecore's GraphQL returns item icons as `https://<cm>/-/icon/<Set>/<size>/<name>`.
That CM handler only returns an icon that is already in the CM's disk cache
(`/temp/iconcache/`, emptied on every restart/deploy) or one requested by a
browser signed in to that CM — from the Marketplace iframe, most icons end up
as a redirect to the login page. Bundling the standard icons makes them show
for every user and environment; the CM is only a fallback for custom icons.

## How it fits together

| Piece | Role |
| --- | --- |
| `tools/sitecore-icons/export-sitecore-icons.ps1` | Run by hand in Sitecore PowerShell Extensions. Packs one icon size into a zip. |
| `assets/sitecore-icons-16x16.zip` | The committed source of truth (~9.2k PNGs, entries `<set>/16x16/<name>`). |
| `scripts/extract-sitecore-icons.ts` | Runs automatically before `npm run dev` / `npm run build`; unpacks the zip when it changed. |
| `public/sitecore-icons/` | Generated and git-ignored — served to the browser. Never edit or commit it. |

## Refreshing the icons

Do this when SitecoreAI ships new icons (e.g. a new icon set shows up as folder
glyphs in the tree).

1. Sign in to a **non-production** SitecoreAI environment and open
   **Desktop → PowerShell ISE** (needs a role allowed to run SPE scripts).
2. Paste the whole of `export-sitecore-icons.ps1` and run it. It prints the icon
   count per set and offers `sitecore-icons-16x16.zip` for download. It only
   reads `sitecore\shell\themes\standard`; the one file it writes (the zip, in
   the data folder) is printed at the end and can be deleted.
3. Replace `assets/sitecore-icons-16x16.zip` with the download and commit it.
4. `npm run dev` / `npm run build` unpack the new zip automatically
   (`npm run icons:extract` forces it).

With direct file access to a Sitecore install instead of SPE, run the script in
Windows PowerShell with explicit paths:

```powershell
.\tools\sitecore-icons\export-sitecore-icons.ps1 -Source "<webroot>\sitecore\shell\themes\standard" -Target .\assets\sitecore-icons-16x16.zip
```

## Licensing

Keep in mind, that the icons are Sitecore's assets.
