"use client";

import React from "react";
import type { OpenFreeMapStyleType } from "./MapLibreCore";

export interface MapLayerBasemapControlsProps {
  showOvertureBuildings?: boolean;
  onToggleOvertureBuildings?: () => void;
  basemapStyle?: OpenFreeMapStyleType;
  onChangeBasemapStyle?: (style: OpenFreeMapStyleType) => void;
}

/**
 * Kontrol ringan di dalam drawer Layer Peta untuk layer bangunan Overture Maps
 * dan pemilihan gaya peta dasar OpenFreeMap (Bright / Liberty).
 */
export function MapLayerBasemapControls({
  showOvertureBuildings,
  onToggleOvertureBuildings,
  basemapStyle,
  onChangeBasemapStyle,
}: MapLayerBasemapControlsProps) {
  if (!onToggleOvertureBuildings && !onChangeBasemapStyle) {
    return null;
  }

  return (
    <>
      {onToggleOvertureBuildings && typeof showOvertureBuildings === "boolean" && (
        <label className="flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showOvertureBuildings}
            onChange={onToggleOvertureBuildings}
            className="rounded accent-[var(--brand-orange)] cursor-pointer"
          />
          <span className="text-[var(--ink-secondary)] font-medium text-sm">
            Bangunan (Overture)
          </span>
        </label>
      )}

      {onChangeBasemapStyle && basemapStyle && (
        <div className="pt-2 mt-1 border-t border-[var(--border-subtle)] space-y-1.5">
          <span className="block text-xs font-semibold text-[var(--ink-muted)]">
            Gaya Peta Dasar
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { id: "bright", label: "Bright" },
                { id: "liberty", label: "Liberty" },
              ] as const
            ).map((opt) => {
              const active = basemapStyle === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeBasemapStyle(opt.id)}
                  className={`py-1.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                    active
                      ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)]"
                      : "bg-[var(--bg-surface-white)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}

export default MapLayerBasemapControls;
