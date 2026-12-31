"use client";

import { useCallback, useSyncExternalStore } from "react";

const TRUST_STORAGE_EVENT = "kosedge-trust-storage";

function subscribe(onStoreChange: () => void) {
  window.addEventListener("storage", onStoreChange);
  window.addEventListener(TRUST_STORAGE_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStoreChange);
    window.removeEventListener(TRUST_STORAGE_EVENT, onStoreChange);
  };
}

function notifyTrustStorage() {
  window.dispatchEvent(new Event(TRUST_STORAGE_EVENT));
}

/** False during SSR/hydration; true after the client store snapshot applies. */
export function useIsClient(): boolean {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

export function useLocalYesFlag(key: string): [boolean, () => void] {
  const stored = useSyncExternalStore(
    subscribe,
    () => {
      try {
        return window.localStorage.getItem(key) === "yes";
      } catch {
        return false;
      }
    },
    () => false,
  );

  const setYes = useCallback(() => {
    try {
      window.localStorage.setItem(key, "yes");
    } catch {
      // Storage may be blocked; still notify this tab.
    }
    notifyTrustStorage();
  }, [key]);

  return [stored, setYes];
}
