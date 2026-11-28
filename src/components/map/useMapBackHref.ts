"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  armLandingReturn,
  getValidReturnSection,
} from "@/components/landing/scrollNavigation";

function subscribeToLocation(onStoreChange: () => void): () => void {
  window.addEventListener("popstate", onStoreChange);
  return () => window.removeEventListener("popstate", onStoreChange);
}

function getBackHrefSnapshot(): string {
  const params = new URLSearchParams(window.location.search);
  const originSection = getValidReturnSection(params.get("from"));
  return originSection ? `/?section=${originSection}` : "/";
}

function getServerBackHrefSnapshot(): string {
  return "/";
}

/**
 * Resolves the back-navigation target for map pages based on the `?from=` query parameter.
 * Also arms exact scroll restoration when returning via browser Back (`popstate`).
 */
export function useMapBackHref(): string {
  useEffect(() => {
    const handlePopState = () => {
      armLandingReturn();
    };
    window.addEventListener("popstate", handlePopState, true);
    return () => window.removeEventListener("popstate", handlePopState, true);
  }, []);

  return useSyncExternalStore(
    subscribeToLocation,
    getBackHrefSnapshot,
    getServerBackHrefSnapshot
  );
}
