"use client";

import { useEffect } from "react";
import {
  consumeHardReloadReset,
  markPendingHardReload,
} from "@/lib/guideVisibility";

/**
 * Komponen global ringan di RootLayout untuk:
 * 1. Mengonsumsi sinyal hard reload jika user menekan Ctrl+Shift+R di landing page maupun di halaman peta.
 * 2. Mencatat shortcut keyboard Ctrl+Shift+R / Cmd+Shift+R sebagai cadangan deteksi sisi klien.
 */
export function HardReloadWatcher() {
  useEffect(() => {
    consumeHardReloadReset();

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === "r") {
        markPendingHardReload();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, []);

  return null;
}

export default HardReloadWatcher;
