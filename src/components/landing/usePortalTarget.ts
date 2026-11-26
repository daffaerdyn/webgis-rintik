"use client";

import { useSyncExternalStore } from "react";

function subscribeToDom(callback: () => void): () => void {
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.body, { childList: true, subtree: true });
  return () => observer.disconnect();
}

/** Resolves a client-only DOM portal container safely across hydration and SPA navigation. */
export function usePortalTarget(elementId: string): HTMLElement | null {
  return useSyncExternalStore(
    subscribeToDom,
    () => (typeof document !== "undefined" ? document.getElementById(elementId) : null),
    () => null
  );
}
