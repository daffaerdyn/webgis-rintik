"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";
import { useMapLibre } from "./MapLibreCore";
import {
  buildCategoryPinHtml,
  buildCompetitorPinHtml,
} from "./MapCustomPins";
import {
  getUmkmSpriteId,
  registerMapLibrePinSprites,
} from "./MapLibrePinSprites";
import type { UmkmItem } from "./MapPengunjungUI";

const SOURCE_ID = "rintik-umkm-pins-source";
export const UMKM_PIN_LAYER_ID = "rintik-umkm-pins-layer";

export interface MapLibrePinLayerProps {
  pins: UmkmItem[];
  variant?: "category" | "competitor";
  categoryOverride?: string | null;
  selectedId?: string | null;
  interactive?: boolean;
  onSelectPin?: (item: UmkmItem) => void;
}

/**
 * Layer Pin UMKM & Kompetitor Berbasis WebGL GPU Sprite MapLibre GL JS.
 * Seluruh ribuan pin dirender langsung di GPU (60fps tanpa JS redraw loop),
 * dan hanya 1 elemen DOM <Marker> yang dibuat untuk pin yang sedang terpilih.
 */
export const MapLibrePinLayer = React.memo(function MapLibrePinLayer({
  pins,
  variant = "category",
  categoryOverride = null,
  selectedId = null,
  interactive = true,
  onSelectPin,
}: MapLibrePinLayerProps) {
  const { map, isStyleReady, styleRevision } = useMapLibre();
  const selectedMarkerRef = useRef<maplibregl.Marker | null>(null);
  const itemsByIdRef = useRef<Map<string, UmkmItem>>(new Map());
  const interactiveRef = useRef(interactive);
  const onSelectPinRef = useRef(onSelectPin);

  // Bangun GeoJSON super ringkas (hanya id & sprite key) agar upload ke GPU < 1ms
  const { geojson, lookup } = useMemo<{
    geojson: FeatureCollection<Point>;
    lookup: Map<string, UmkmItem>;
  }>(() => {
    const mapLookup = new Map<string, UmkmItem>();
    const features = pins.map((item, idx) => {
      const id = String(item.id_umkm || idx);
      mapLookup.set(id, item);
      return {
        type: "Feature" as const,
        geometry: {
          type: "Point" as const,
          coordinates: [item.longitude, item.latitude],
        },
        properties: {
          id,
          sprite: getUmkmSpriteId(variant, categoryOverride || item.kategori),
        },
      };
    });
    return {
      geojson: {
        type: "FeatureCollection",
        features,
      },
      lookup: mapLookup,
    };
  }, [pins, variant, categoryOverride]);

  const geojsonRef = useRef(geojson);
  const selectedIdRef = useRef(selectedId);

  useEffect(() => {
    interactiveRef.current = interactive;
    onSelectPinRef.current = onSelectPin;
    itemsByIdRef.current = lookup;
    geojsonRef.current = geojson;
    selectedIdRef.current = selectedId;
  }, [interactive, onSelectPin, lookup, geojson, selectedId]);

  const selectedItem = useMemo(() => {
    if (!selectedId) return null;
    return pins.find((p) => String(p.id_umkm) === String(selectedId)) || null;
  }, [pins, selectedId]);

  // 1. Daftarkan sprite, source, layer, dan event listener sekali per style load
  useEffect(() => {
    if (!map || !isStyleReady) return;

    registerMapLibrePinSprites(map);

    if (!map.getSource(SOURCE_ID)) {
      map.addSource(SOURCE_ID, {
        type: "geojson",
        data: geojsonRef.current,
      });
    } else {
      (map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource).setData(geojsonRef.current);
    }

    if (!map.getLayer(UMKM_PIN_LAYER_ID)) {
      map.addLayer({
        id: UMKM_PIN_LAYER_ID,
        type: "symbol",
        source: SOURCE_ID,
        layout: {
          "icon-image": ["get", "sprite"],
          "icon-anchor": "bottom",
          "icon-allow-overlap": true,
          "icon-ignore-placement": true,
        },
        filter: ["!=", ["get", "id"], selectedIdRef.current || ""],
      });
    }

    const handleClick = (e: maplibregl.MapLayerMouseEvent) => {
      if (!interactiveRef.current) return;
      const feat = e.features?.[0];
      const id = feat?.properties?.id ? String(feat.properties.id) : null;
      if (!id) return;
      const item = itemsByIdRef.current.get(id);
      if (item && onSelectPinRef.current) {
        onSelectPinRef.current(item);
      }
    };

    const handleMouseEnter = () => {
      if (interactiveRef.current) {
        map.getCanvas().style.cursor = "pointer";
      }
    };

    const handleMouseLeave = () => {
      map.getCanvas().style.cursor = "";
    };

    map.on("click", UMKM_PIN_LAYER_ID, handleClick);
    map.on("mouseenter", UMKM_PIN_LAYER_ID, handleMouseEnter);
    map.on("mouseleave", UMKM_PIN_LAYER_ID, handleMouseLeave);

    return () => {
      try {
        map.off("click", UMKM_PIN_LAYER_ID, handleClick);
        map.off("mouseenter", UMKM_PIN_LAYER_ID, handleMouseEnter);
        map.off("mouseleave", UMKM_PIN_LAYER_ID, handleMouseLeave);
        if (map.getStyle()) {
          if (map.getLayer(UMKM_PIN_LAYER_ID)) map.removeLayer(UMKM_PIN_LAYER_ID);
          if (map.getSource(SOURCE_ID)) map.removeSource(SOURCE_ID);
        }
      } catch {
        // map mungkin sudah di-remove saat unmount
      }
    };
  }, [map, isStyleReady, styleRevision]);

  // 2. Update data GeoJSON secara instan ketika filter berubah (tanpa hapus/buat ulang layer)
  useEffect(() => {
    if (!map || !isStyleReady) return;
    const src = map.getSource(SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (src) {
      src.setData(geojson);
    }
  }, [map, isStyleReady, geojson, styleRevision]);

  // 3. Filter pin terpilih dari GPU layer secara instan (O(1) tanpa setData ulang)
  useEffect(() => {
    if (!map || !isStyleReady || !map.getLayer(UMKM_PIN_LAYER_ID)) return;
    map.setFilter(UMKM_PIN_LAYER_ID, ["!=", ["get", "id"], selectedId ? String(selectedId) : ""]);
  }, [map, isStyleReady, selectedId, styleRevision]);

  // 4. Render 1 DOM Marker menonjol untuk pin yang sedang terpilih
  useEffect(() => {
    if (selectedMarkerRef.current) {
      selectedMarkerRef.current.remove();
      selectedMarkerRef.current = null;
    }

    if (!map || !selectedItem) return;

    const el = document.createElement("div");
    el.innerHTML =
      variant === "competitor"
        ? buildCompetitorPinHtml(categoryOverride || selectedItem.kategori, true)
        : buildCategoryPinHtml(categoryOverride || selectedItem.kategori, true);
    el.style.zIndex = "20";
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      (ev as unknown as { _rintikMarkerClicked?: boolean })._rintikMarkerClicked = true;
      if (interactiveRef.current && onSelectPinRef.current) {
        onSelectPinRef.current(selectedItem);
      }
    });

    const marker = new maplibregl.Marker({
      element: el,
      anchor: "bottom",
    })
      .setLngLat([selectedItem.longitude, selectedItem.latitude])
      .addTo(map);

    selectedMarkerRef.current = marker;

    return () => {
      marker.remove();
      if (selectedMarkerRef.current === marker) {
        selectedMarkerRef.current = null;
      }
    };
  }, [map, selectedItem, variant, categoryOverride, styleRevision]);

  return null;
});

export default MapLibrePinLayer;
