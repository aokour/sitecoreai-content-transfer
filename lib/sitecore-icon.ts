"use client";

import { useCallback, useMemo, useState } from "react";
import {
  BUNDLED_ICON_BASE,
  bundledIconRelativePath,
  parseIconUrl,
} from "./sitecore-icon-paths";

// Sitecore's GraphQL `icon` field returns a URL on the CM host:
//  - theme icons: https://<cm>/-/icon/<Set>/<size>/<name>, where the path is the
//    item's (or its template's) __Icon value, e.g. Network/16x16/home.png;
//  - media items: a media-library thumbnail (https://<cm>/-/media/…), served
//    by the media handler, which doesn't need a CM sign-in.
//
// The CM's /-/icon/ handler only generates an icon for a signed-in CM session;
// otherwise it can only redirect to its disk cache (/temp/iconcache/: per
// instance, wiped on restart, filled only by people browsing the CM) or to the
// login page. From the Marketplace iframe that's unreliable, so theme icons
// come from the copies bundled in public/sitecore-icons/ (unpacked from
// assets/sitecore-icons-16x16.zip by scripts/extract-sitecore-icons.ts). The
// CM is only a fallback for icons we don't ship (custom icons, newer sets):
//   1. bundled copy         — always works for standard Sitecore icons
//   2. CM icon cache        — works if someone has viewed the icon on that CM
//   3. CM icon generator    — works if this browser has a CM session
//   4. none → the caller's generic glyph
// Media thumbnails are used as returned.

/**
 * How long a failed URL is skipped by other rows. Short, so icons that become
 * available (a CM sign-in, a warmed cache) show up on the next expand.
 */
const FAILURE_TTL_MS = 2 * 60_000;

/** URL → time it last failed. Shared so each row doesn't re-request a known failure. */
const failedAt = new Map<string, number>();

function isKnownFailure(url: string): boolean {
  const at = failedAt.get(url);
  return at !== undefined && Date.now() - at < FAILURE_TTL_MS;
}

/** URLs to try for an icon, most reliable first. */
export function getIconUrlCandidates(rawUrl: string): string[] {
  const ref = parseIconUrl(rawUrl);
  if (!ref) return [rawUrl];
  const candidates = [`${BUNDLED_ICON_BASE}/${bundledIconRelativePath(ref)}`];
  // Only an absolute URL points at the CM; a relative one would resolve
  // against this app's own origin.
  if (/^https?:\/\//i.test(rawUrl)) {
    candidates.push(rawUrl.replace(/\/-\/icon\//i, "/temp/iconcache/"), rawUrl);
  }
  return candidates;
}

interface IconState {
  rawUrl: string;
  index: number;
  loaded: boolean;
}

/**
 * Resolves a Sitecore icon URL to a renderable `src`, walking the candidates
 * above as they fail. `loaded` turns true only once an image has actually
 * loaded — until then the caller should show its generic glyph, so failures
 * never flash as broken images. `unavailable` is true when there's no icon or
 * every candidate failed.
 */
export function useSitecoreIcon(rawUrl?: string): {
  src: string | null;
  loaded: boolean;
  unavailable: boolean;
  onLoad: () => void;
  onError: () => void;
} {
  const key = rawUrl ?? "";
  const candidates = useMemo(
    () => (rawUrl ? getIconUrlCandidates(rawUrl) : []),
    [rawUrl],
  );
  const [state, setState] = useState<IconState>({
    rawUrl: key,
    index: 0,
    loaded: false,
  });

  // Derive rather than trust that a row never changes icon — progress made on
  // a previous URL must not apply to a new one.
  const current =
    state.rawUrl === key ? state : { rawUrl: key, index: 0, loaded: false };
  let index = current.index;
  if (!current.loaded) {
    while (index < candidates.length && isKnownFailure(candidates[index])) {
      index++;
    }
  }
  const src = candidates[index] ?? null;

  const onLoad = useCallback(() => {
    if (!src) return;
    failedAt.delete(src);
    setState({ rawUrl: key, index, loaded: true });
  }, [key, index, src]);

  const onError = useCallback(() => {
    if (!src) return;
    failedAt.set(src, Date.now());
    setState({ rawUrl: key, index: index + 1, loaded: false });
  }, [key, index, src]);

  return {
    src,
    loaded: current.loaded && src !== null,
    unavailable: src === null,
    onLoad,
    onError,
  };
}
