# SitecoreAI Content Transfer

A Sitecore Marketplace app for moving content between SitecoreAI environments. Compare two environments side by side, choose the items you want, and copy them across, or save them to a backup file you can restore later.

Built by [Americaneagle.com](https://www.americaneagle.com) on Sitecore's Content Transfer API. The app runs entirely in the browser, inside the SitecoreAI portal. It has no backend and no database.

![Dashboard with a QA to Production transfer ready to start](docs/images/dashboard.png)

**Contents:** [What it does](#what-it-does) · [Transfer](#transfer) · [Backup](#backup) · [Restore](#restore) · [Scope and merge strategy](#scope-and-merge-strategy) · [Before you run it](#before-you-run-it) · [Getting started](#getting-started) · [Local Docker](#local-docker-environments) · [Troubleshooting](#troubleshooting) · [Development](#development)

## What it does

| Workflow | From | To | Use it to |
| --- | --- | --- | --- |
| **Transfer** | An environment | Another environment | Promote content from QA to Production, or refresh Development with live content |
| **Backup** | An environment | A `.zip` file on your computer | Keep a copy before a risky change |
| **Restore** | A backup `.zip` | An environment | Put saved content back, or load it into a different environment |

Each workflow is a short wizard: choose the environments, choose the items, review, then run. Nothing is written to an environment until you confirm.

New users can open a short overview from **New here? See how it works** on the dashboard. The wizards have **Help** and **Tips** buttons.

![First-run overview explaining the four steps of a transfer](docs/images/overview.png)

## Transfer

### Compare and choose items

The source and destination content trees sit side by side, and expand together.

![Source and destination trees with modified and missing items marked](docs/images/transfer-items.png)

- **See differences.** An amber dot marks items whose revision differs between the two environments. Greyed-out items don't exist on that side.
- **Add items** one at a time, or use **Add all children** on a folder and exclude the ones you don't want. The folder itself isn't included when you add its children.
- **Recognise items** by their Sitecore icon and template name. Template names can be switched off.
- **Set scope and merge strategy** for each selection. The app warns you when selected paths overlap.
- **Use the keyboard.** <kbd>↑</kbd> <kbd>↓</kbd> move, <kbd>→</kbd> expands, <kbd>←</kbd> collapses, <kbd>Enter</kbd> previews and <kbd>A</kbd> adds the item.

### Compare fields

Select an item and open **Field Comparison** to see its field values in both environments. Only the differences are shown at first; **Show all fields** lists the rest.

![Field comparison showing two fields that differ](docs/images/field-comparison.png)

### Review and confirm

The review lists every path that will be written. Expand a path to check what is in the destination now, and what the merge strategy will do to it. A final confirmation names the source and destination.

![Review step with one path expanded](docs/images/transfer-review.png)

![Confirmation dialog naming the source and destination](docs/images/transfer-confirm.png)

### Follow the run

A run goes through four phases: create, package, transfer and import. You can cancel until the import begins. If a run fails, you can try again or go back and edit the setup.

![Transfer in progress at the Transfer phase](docs/images/transfer-progress.png)

## Backup

Choose one environment and the items to save. The app packages them, downloads the content and saves a single `.zip` file. You can cancel at any point.

![Backup item picker with all children of Home added](docs/images/backup-items.png)

The scope and merge strategy you choose here are saved in the backup and applied when it is restored. They can't be changed at restore time.

## Restore

Choose a backup file, check its details, pick a destination and preview the effect. The app warns you if you are restoring into the environment the backup came from.

![Restore preview listing the paths a backup will write](docs/images/restore-preview.png)

- A backup is restored as a whole. You can't pick individual items from it.
- The content inside a backup is encrypted by Sitecore, so the preview can't list every item. It shows the paths recorded in the backup next to what is in the destination now.
- You can cancel while the file is uploading, but not once the import begins.

## Scope and merge strategy

**Scope** decides how much is copied:

| Scope | Copies |
| --- | --- |
| **Single Item** | Only the selected item |
| **Item & Descendants** | The item and everything below it |

**Merge strategy** decides what happens when an item already exists in the destination:

| Strategy | Existing items | Items only in the destination |
| --- | --- | --- |
| **Override Existing** | Overwritten | Left alone |
| **Keep Existing** | Left untouched; only missing items are added | Left alone |
| **Override Tree** | Overwritten | **Deleted**, because the whole tree is replaced |

Override Tree requires an extra acknowledgement before the run can start.

## Before you run it

- **There is no undo.** Back up the destination paths first if you may need them again.
- **Keep the tab open** until the run finishes. The browser does the work, so closing the tab stops it.
- **Runs aren't recorded.** Once you leave the progress screen, its status is gone.
- **Long imports may outlast the progress screen.** After about six minutes the app reports that the destination is still importing, and offers **Keep waiting**.
- **Store backups carefully.** They contain your content.

### Where your data goes

Content passes through your browser from the source to the destination, or to the file you save. The app has no server that receives it. The browser's local storage holds only display preferences, which tips you have seen and, if Local Docker is enabled, the Docker environments you registered, including their access tokens.

## Getting started

### You need

- A SitecoreAI organization, with at least two environments for transfers (one is enough for backup and restore)
- The **Organization Admin** or **Organization Owner** role, to register and install the app
- [Node.js](https://nodejs.org) 22.18 or later (or 23.6 or later). The build scripts run TypeScript files directly, which older versions don't support.

### 1. Run the app

```bash
git clone https://github.com/aokour/sitecoreai-content-transfer.git
cd sitecoreai-content-transfer
npm install
npm run dev
```

The app is served at `http://localhost:3000`. Opened directly, it stays on the loading screen, because it needs the Sitecore portal around it. Continue with the next step to open it there.

### 2. Register it in Sitecore

In the Sitecore Cloud Portal, open **App studio** and create an app of type **Custom**. Then configure:

| Setting | Value |
| --- | --- |
| Extension points | **Standalone** or SitecoreAI **Full screen**, with the route URL `/` |
| API access | The SitecoreAI APIs |
| Permissions | **Download files**, which backups need |
| Deployment URL | `http://localhost:3000` for development, or your public HTTPS address |

Add a logo and activate the app.

### 3. Install it

In **My apps**, install the app and select every environment you want to use. An environment that isn't selected won't appear in the app. To change the selection later, use **More actions → Update installation options**.

Sitecore's documentation covers each step:
[create](https://doc.sitecore.com/mp/en/developers/marketplace/create-a-custom-marketplace-app.html) ·
[register](https://doc.sitecore.com/mp/en/developers/marketplace/register-a-custom-app.html) ·
[configure and activate](https://doc.sitecore.com/mp/en/developers/marketplace/configure-and-activate-a-custom-app.html) ·
[install](https://doc.sitecore.com/mp/en/developers/marketplace/install-an-activated-custom-app.html) ·
[test and debug](https://doc.sitecore.com/mp/en/developers/marketplace/testing-and-debugging-a-marketplace-app.html)

### Deploy

Sitecore doesn't host Marketplace apps. Deploy this one to any host that runs Next.js, build it with `npm run build`, start it with `npm run start`, and set the app's deployment URL to its public HTTPS address.

Before you publish your own deployment, replace the text in `app/privacy` and `app/terms`. Both pages are placeholder drafts.

## Local Docker environments

The app can also use a SitecoreAI instance running in Docker on your machine as a source or destination. This is off by default. Users of the hosted app can request it from [Americaneagle.com](https://www.americaneagle.com). In your own copy, create `.env.local`:

```bash
NEXT_PUBLIC_ENABLE_LOCAL_DOCKER=true
```

The value is read at build time, so restart the dev server or rebuild after changing it.

Then add the environment from the dashboard. You need:

- **The instance's base URL**, for example `https://xmcloudcm.localhost`
- **An access token.** Run `dotnet sitecore cloud login` in your Sitecore project, then import `.sitecore/user.json` or paste the token.
- **CORS enabled** on the container for the app's address
- **An Azure Blob Storage connection string** on the container, if it will be a destination

> [!NOTE]
> Importing into a local Docker destination hasn't been verified end to end against a real container.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| The app stays on the loading screen | Open it from the Sitecore portal, not directly in a browser tab. |
| An environment is missing | Update the installation options in **My apps** and select it. |
| A backup doesn't save | Enable the **Download files** permission, then test saving at `/diagnostics/download`. |
| A local Docker environment won't connect | Check that the token hasn't expired, then test the connection at `/diagnostics/local-docker`. |
| The app says it is still importing | The destination already has the content. Choose **Keep waiting**; don't start the transfer again. |
| Part of a tree fails to load | Click the error icon on that item to retry. |

The diagnostics pages open without the Sitecore portal, but they are most useful at their route inside it, where the portal's restrictions apply.

## Development

### Commands

| Command | Does |
| --- | --- |
| `npm run dev` | Starts the development server |
| `npm run build` | Creates a production build |
| `npm run start` | Serves the production build |
| `npm run lint` | Runs ESLint |
| `npm run verify:archive` | Checks that a backup file can be written and read back; run it after changing the format |
| `npm run icons:extract` | Unpacks the Sitecore icons; `dev` and `build` do this automatically |

### Built with

Next.js 16, React 19, TypeScript, Tailwind CSS 4, shadcn/ui, the Sitecore Marketplace SDK and zip.js.

### Project layout

```text
app/(marketplace)/            Dashboard and the three wizards
app/diagnostics/              Download and local Docker test pages
components/content-transfer/  Wizards, item trees, review and help
components/ui/                shadcn/ui components
hooks/                        Transfer, backup, restore and tree logic
lib/environment-client/       How the app talks to cloud and Docker environments
lib/backup-archive.ts         Backup file format
assets/, tools/               Bundled Sitecore icons and the script that exports them
```

### How a transfer works

1. The app asks the source to package the selected items.
2. It checks the source every 3 seconds until the package is ready.
3. It downloads each chunk of the package and uploads it, unchanged, to the destination. A failed chunk is tried again with increasing delays.
4. It asks the destination to import the package, and checks until that finishes.

Backup does the first three steps, but writes the chunks to a file. Restore reads the chunks from the file, then uploads and imports them.

### Backup file format

A backup is a standard ZIP file:

```text
manifest.json                       Format version, label, source, paths, scope and strategy
chunks/<media|content>/<set>/<n>.raif   Chunks exactly as Sitecore returned them
```

### More documentation

- [CLAUDE.md](CLAUDE.md): detailed architecture notes
- [Marketplace SDK guide](docs/Sitecore_XMC_MARKETPLACE_SDK_GUIDE.md)
- [Refreshing the Sitecore icons](tools/sitecore-icons/README.md)

### Smaller screens

The layout adapts to narrower windows. The sidebar becomes a top bar, and tree rows drop detail when their pane is narrow.

<img src="docs/images/small-screen.png" alt="Item picker in a narrow window, with the sidebar replaced by a top bar" width="480">
