"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Resolves a client-only DOM portal container safely across hydration and SPA navigation.
 * Disables MutationObserver entirely when `enabled` is false (e.g., host passed as prop)
 * and immediately disconnects as soon as the target element exists in the DOM.
 */
export function usePortalTarget(
  elementId: string,
  enabled = true
): HTMLElement | null {
  const subscribe = useCallback(
    (callback: () => void) => {
      if (!enabled || typeof document === "undefined") {
        return () => {};
      }
      if (document.getElementById(elementId)) {
        return () => {};
      }

      const observer = new MutationObserver(() => {
        if (document.getElementById(elementId)) {
          observer.disconnect();
          callback();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
      return () => observer.disconnect();
    },
    [elementId, enabled]
  );

  const getSnapshot = useCallback(
    () =>
      enabled && typeof document !== "undefined"
        ? document.getElementById(elementId)
        : null,
    [elementId, enabled]
  );

  return useSyncExternalStore(subscribe, getSnapshot, () => null);
}
