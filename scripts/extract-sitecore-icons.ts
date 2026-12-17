/**
 * Unpacks the committed Sitecore icon zip into public/sitecore-icons/, where
 * the app serves them (see lib/sitecore-icon.ts). Runs automatically before
 * `npm run dev` and `npm run build`; skipped when the zip hasn't changed since
 * the last extraction.
 *
 *   node scripts/extract-sitecore-icons.ts [zip] [--if-changed]
 *
 * The zip (default: assets/sitecore-icons-16x16.zip) is the source of truth and
 * is the only thing committed; public/sitecore-icons/ is generated and
 * git-ignored. Its entries are <set>/<size>/<name> — the layout
 * tools/sitecore-icons/export-sitecore-icons.ps1 produces. To refresh the
 * icons, see tools/sitecore-icons/README.md.
 *
 * Output is lowercased: Sitecore serves icons case-insensitively and the app
 * looks them up in lowercase.
 */
import { Uint8ArrayReader, Uint8ArrayWriter, ZipReader, configure } from "@zip.js/zip.js";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, extname, join, relative, resolve } from "node:path";
import {
  BUNDLED_ICON_BASE,
  BUNDLED_ICON_SIZE,
  SIZE_SEGMENT_PATTERN,
} from "../lib/sitecore-icon-paths.ts";

configure({ useWebWorkers: false });

const ROOT = resolve(import.meta.dirname, "..");
const DEFAULT_ZIP = join(ROOT, "assets", `sitecore-icons-${BUNDLED_ICON_SIZE}.zip`);
const OUTPUT_DIR = join(ROOT, "public", BUNDLED_ICON_BASE.slice(1));
/** Hash of the zip last extracted — lets `--if-changed` skip the work. */
const STAMP_FILE = join(OUTPUT_DIR, ".source-sha256");
const IMAGE_EXTENSIONS = new Set([".png", ".gif", ".jpg", ".jpeg"]);
/** Files written concurrently — plenty for ~9k small files without exhausting handles. */
const WRITE_CONCURRENCY = 64;

const args = process.argv.slice(2);
const ifChanged = args.includes("--if-changed");
const zipPath = resolve(args.find((a) => !a.startsWith("--")) ?? DEFAULT_ZIP);

async function main() {
  const zipBytes = await readFile(zipPath).catch(() => null);
  if (!zipBytes) {
    console.error(`Icon zip not found: ${relative(ROOT, zipPath)}`);
    process.exit(1);
  }

  const hash = createHash("sha256").update(zipBytes).digest("hex");
  if (ifChanged) {
    const stamp = await readFile(STAMP_FILE, "utf8").catch(() => "");
    if (stamp.trim() === hash) return;
  }

  console.log(`Extracting Sitecore icons from ${relative(ROOT, zipPath)}…`);
  await rm(OUTPUT_DIR, { recursive: true, force: true });

  // Collect first, so files can be written concurrently below.
  const files = new Map<string, Uint8Array>();
  const countBySet = new Map<string, number>();
  const otherSizes = new Set<string>();
  const reader = new ZipReader(new Uint8ArrayReader(zipBytes));
  try {
    for (const entry of await reader.getEntries()) {
      if (entry.directory || !entry.getData) continue;
      const [set, size, ...rest] = entry.filename.replace(/\\/g, "/").split("/").filter(Boolean);
      if (!set || !size || rest.length === 0 || !SIZE_SEGMENT_PATTERN.test(size)) continue;
      if (!IMAGE_EXTENSIONS.has(extname(entry.filename).toLowerCase())) continue;
      if (size.toLowerCase() !== BUNDLED_ICON_SIZE) {
        otherSizes.add(size);
        continue;
      }
      const rel = `${set}/${size}/${rest.join("/")}`.toLowerCase();
      if (files.has(rel)) continue;
      files.set(rel, await entry.getData(new Uint8ArrayWriter()));
      countBySet.set(set.toLowerCase(), (countBySet.get(set.toLowerCase()) ?? 0) + 1);
    }
  } finally {
    await reader.close();
  }

  if (files.size === 0) {
    console.error(
      `No ${BUNDLED_ICON_SIZE} icons in ${relative(ROOT, zipPath)}` +
        (otherSizes.size ? ` (found ${[...otherSizes].join(", ")} — BUNDLED_ICON_SIZE in lib/sitecore-icon-paths.ts must match)` : ""),
    );
    process.exit(1);
  }

  const entries = [...files.entries()];
  for (let i = 0; i < entries.length; i += WRITE_CONCURRENCY) {
    await Promise.all(
      entries.slice(i, i + WRITE_CONCURRENCY).map(async ([rel, data]) => {
        const target = join(OUTPUT_DIR, ...rel.split("/"));
        await mkdir(dirname(target), { recursive: true });
        await writeFile(target, data);
      }),
    );
  }
  await writeFile(STAMP_FILE, hash);

  const bytes = entries.reduce((sum, [, data]) => sum + data.byteLength, 0);
  console.log(
    `${files.size} icons in ${countBySet.size} sets, ${(bytes / 1024 / 1024).toFixed(1)} MB → ${relative(ROOT, OUTPUT_DIR)}`,
  );
}

await main();
