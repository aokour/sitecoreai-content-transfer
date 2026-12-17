// Path mapping between Sitecore icon references and the icon files bundled in
// public/sitecore-icons/. Shared by the app (lib/sitecore-icon.ts) and the
// extract script (scripts/extract-sitecore-icons.ts) so both agree on the layout.
// Keep this file free of browser/React APIs — the script runs it under Node.

/**
 * The one icon size bundled with the app (rendered at 16 CSS px). Must match
 * the size in assets/sitecore-icons-<size>.zip — the extract script only
 * unpacks this size.
 */
export const BUNDLED_ICON_SIZE = "16x16";

/** Public URL prefix of the bundled icons (the folder under public/). */
export const BUNDLED_ICON_BASE = "/sitecore-icons";

/** Matches a size segment such as 16x16 or 128x128. */
export const SIZE_SEGMENT_PATTERN = /^\d+x\d+$/;

/** Marker Sitecore puts in front of a theme icon path in icon URLs. */
const ICON_HANDLER = "/-/icon/";

/**
 * A theme icon reference, e.g. Network/16x16/home.png → set "network",
 * size "16x16", name "home.png". Lowercased: IIS serves these
 * case-insensitively, and the bundled files are stored lowercase.
 */
export interface IconRef {
  set: string;
  size: string;
  name: string;
}

/**
 * Parses a theme icon path (`<Set>/<size>/<name>`), as stored in __Icon or
 * found inside the theme zips. Returns null for anything else.
 */
export function parseIconPath(path: string): IconRef | null {
  const parts = path
    .replace(/[?#].*$/, "")
    .replace(/\\/g, "/")
    .split("/")
    .filter(Boolean);
  const sizeAt = parts.findIndex((p) => SIZE_SEGMENT_PATTERN.test(p));
  if (sizeAt < 1 || sizeAt === parts.length - 1) return null;
  return {
    set: parts[sizeAt - 1].toLowerCase(),
    size: parts[sizeAt].toLowerCase(),
    name: parts
      .slice(sizeAt + 1)
      .join("/")
      .toLowerCase(),
  };
}

/**
 * Parses the URL Sitecore's GraphQL `icon` field returns
 * (`https://<cm>/-/icon/<Set>/<size>/<name>`). Returns null for URLs that
 * aren't theme icons — notably media-library thumbnails (`/-/media/…`).
 */
export function parseIconUrl(url: string): IconRef | null {
  const at = url.toLowerCase().indexOf(ICON_HANDLER);
  if (at < 0) return null;
  return parseIconPath(url.slice(at + ICON_HANDLER.length));
}

/** Relative path of an icon inside the bundle folder, at the bundled size. */
export function bundledIconRelativePath(ref: IconRef): string {
  return `${ref.set}/${BUNDLED_ICON_SIZE}/${ref.name}`;
}
