"use client";

import { useCallback, useSyncExternalStore } from "react";

// "Show template names" preference for the item trees (on by default) — a per-browser display
// choice, so it's kept in localStorage rather than in any one wizard's state.
// useSyncExternalStore keeps every tree on the page (and other tabs) in sync,
// and renders the default on the server so hydration never mismatches.

// v2: the default changed from off to on. A v1 value was chosen against the old
// default, so it is ignored rather than hiding the new one.
const STORAGE_KEY = "sitecoreai-content-transfer:show-template-names:v2";

// The native "storage" event only fires in *other* tabs, so same-tab
// subscribers are notified through this custom event (same pattern as
// lib/environment-client/local-docker-storage.ts).
const CHANGED_EVENT = "sitecoreai-content-transfer:show-template-names-changed";

/** Used when localStorage is unavailable (e.g. blocked in the iframe), so the
 * toggle still works for this page load. */
let memoryValue = true;

function read(): boolean {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === null ? memoryValue : stored === "true";
  } catch {
    return memoryValue;
  }
}

function subscribe(onChange: () => void): () => void {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) onChange();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CHANGED_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CHANGED_EVENT, onChange);
  };
}

export function useShowTemplateNames(): [boolean, (show: boolean) => void] {
  const show = useSyncExternalStore(subscribe, read, () => true);

  const setShow = useCallback((next: boolean) => {
    memoryValue = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, String(next));
    } catch {
      // Storage unavailable — the choice lasts for this page load only.
    }
    window.dispatchEvent(new Event(CHANGED_EVENT));
  }, []);

  return [show, setShow];
}
