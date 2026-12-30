"use client";

import { useCallback, useSyncExternalStore } from "react";

// Which first-run tips this browser has already finished or dismissed. Same
// storage pattern as use-show-template-names.ts: localStorage, plus a custom
// event because the native "storage" event only fires in other tabs.

/** "dashboard-intro": the overview on the Dashboard.
 *  "item-picker": the tips for the item tree (transfer and backup). */
export type FirstRunTip = "dashboard-intro" | "item-picker";

const STORAGE_PREFIX = "sitecoreai-content-transfer:first-run-tip-seen:v1:";
const CHANGED_EVENT = "sitecoreai-content-transfer:first-run-tip-changed";

/** Used when localStorage is unavailable (e.g. blocked in the iframe), so a
 *  dismissed tip at least stays dismissed for this page load. */
const memorySeen = new Set<FirstRunTip>();

function isSeen(tip: FirstRunTip): boolean {
  try {
    return (
      window.localStorage.getItem(STORAGE_PREFIX + tip) === "true" ||
      memorySeen.has(tip)
    );
  } catch {
    return memorySeen.has(tip);
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key.startsWith(STORAGE_PREFIX)) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGED_EVENT, onChange);
  };
}

export function setFirstRunTipSeen(tip: FirstRunTip, seen: boolean) {
  if (seen) memorySeen.add(tip);
  else memorySeen.delete(tip);
  try {
    if (seen) window.localStorage.setItem(STORAGE_PREFIX + tip, "true");
    else window.localStorage.removeItem(STORAGE_PREFIX + tip);
  } catch {
    // Storage unavailable: the choice lasts for this page load only.
  }
  window.dispatchEvent(new Event(CHANGED_EVENT));
}

/** Whether a tip has been seen, and a setter. Treated as seen on the server,
 *  so a returning user never gets a flash of it. */
export function useFirstRunTip(
  tip: FirstRunTip,
): [boolean, (seen: boolean) => void] {
  const seen = useSyncExternalStore(
    subscribe,
    () => isSeen(tip),
    () => true,
  );
  const setSeen = useCallback(
    (next: boolean) => setFirstRunTipSeen(tip, next),
    [tip],
  );
  return [seen, setSeen];
}
