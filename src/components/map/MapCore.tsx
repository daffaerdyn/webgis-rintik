"use client";

import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import { Protocol } from "pmtiles";
import "maplibre-gl/dist/maplibre-gl.css";

/**
 * Koordinat pusat Kota Bogor dan konfigurasi default.
 * Catatan: BOGOR_COORDINATES.center tetap [lat, lng] untuk kompatibilitas API internal,
 * dan otomatis dikonversi ke [lng, lat] saat diteruskan ke MapLibre GL JS.
 */
export const BOGOR_COORDINATES = {
  center: [-6.5950, 106.7900] as [number, number],
  defaultZoom: 12.4,
  minZoom: 10.5,
  maxZoom: 19,
  bounds: {
    minLat: -6.68,
    maxLat: -6.50,
    minLng: 106.73,
    maxLng: 106.85,
  },
};

export type OpenFreeMapStyleType = "bright" | "liberty";

export const OPENFREEMAP_STYLES: Record<OpenFreeMapStyleType, { label: string; url: string }> = {
  bright: {
    label: "Terang & Bersih (Bright)",
    url: "https://tiles.openfreemap.org/styles/bright",
  },
  liberty: {
    label: "Detail Klasik (Liberty)",
    url: "https://tiles.openfreemap.org/styles/liberty",
  },
};

const OVERTURE_SOURCE_ID = "rintik-overture-buildings";
const OVERTURE_LAYER_ID = "rintik-overture-buildings-fill";
const INTERACTIVE_PIN_LAYERS = ["rintik-umkm-pins-layer", "rintik-sekolah-pins-layer"];

let maplibreRuntimeConfigured = false;
function ensureMapLibreRuntime() {
  if (typeof window === "undefined" || maplibreRuntimeConfigured) return;
  try {
    maplibregl.setWorkerUrl("/workers/maplibre-gl-worker.mjs");
    maplibregl.setWorkerCount(2);
    const protocol = new Protocol({ metadata: true });
    maplibregl.addProtocol("pmtiles", protocol.tile);
    maplibreRuntimeConfigured = true;
  } catch {
    maplibreRuntimeConfigured = true;
  }
}

export interface MapCoreContextValue {
  map: maplibregl.Map | null;
  isStyleReady: boolean;
  styleRevision: number;
  getFirstSymbolLayerId: () => string | undefined;
}

const MapCoreContext = createContext<MapCoreContextValue>({
  map: null,
  isStyleReady: false,
  styleRevision: 0,
  getFirstSymbolLayerId: () => undefined,
});

export function useMapCore(): MapCoreContextValue {
  return useContext(MapCoreContext);
}

/**
 * Cari layer symbol pertama agar poligon/layer tematik selalu tersisip di bawah label jalan & POI.
 */
export function findFirstSymbolLayerId(map: maplibregl.Map): string | undefined {
  const layers = map.getStyle()?.layers;
  if (!layers) return undefined;
  const firstSymbol = layers.find((l) => l.type === "symbol");
  return firstSymbol?.id;
}

/**
 * Terapkan layer bangunan Overture Maps (PMTiles lokal Kota Bogor) secara ringan:
 * - Matikan layer 3D fill-extrusion berat & duplikat OSM building agar tidak double-overdraw GPU.
 * - Tampilkan footprint Overture mulai zoom 14 ke atas, non-interaktif (tanpa hit-test).
 */
function syncOvertureBuildingsLayer(map: maplibregl.Map, showBuildings: boolean) {
  let styleObj: maplibregl.StyleSpecification | undefined;
  try {
    styleObj = map.getStyle();
  } catch {
    return;
  }
  if (!styleObj) return;

  const styleLayers = styleObj.layers || [];

  // Matikan 3D extrusion berat di style Liberty agar selalu 60fps ringan
  for (const layer of styleLayers) {
    if (layer.id === "building-3d") {
      try {
        map.setLayoutProperty(layer.id, "visibility", "none");
      } catch {
        // noop
      }
    }
    // Saat Overture aktif, sembunyikan layer bangunan OSM bawaan basemap supaya tidak tergambar 2x
    if (layer.id === "building" || layer.id === "building-top") {
      try {
        map.setLayoutProperty(layer.id, "visibility", showBuildings ? "none" : "visible");
      } catch {
        // noop
      }
    }
  }

  if (!showBuildings) {
    if (map.getLayer(OVERTURE_LAYER_ID)) {
      map.setLayoutProperty(OVERTURE_LAYER_ID, "visibility", "none");
    }
    return;
  }

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const pmtilesUrl = `pmtiles://${origin}/api/tiles/overture_bogor_buildings.pmtiles`;

  if (!map.getSource(OVERTURE_SOURCE_ID)) {
    map.addSource(OVERTURE_SOURCE_ID, {
      type: "vector",
      url: pmtilesUrl,
    });
  }

  if (!map.getLayer(OVERTURE_LAYER_ID)) {
    const beforeId = findFirstSymbolLayerId(map);
    map.addLayer(
      {
        id: OVERTURE_LAYER_ID,
        type: "fill",
        source: OVERTURE_SOURCE_ID,
        "source-layer": "building",
        minzoom: 14,
        paint: {
          "fill-color": "#ECE6DA",
          "fill-outline-color": "#D4CCB8",
          "fill-opacity": ["interpolate", ["linear"], ["zoom"], 14, 0.35, 14.5, 0.9],
        },
      },
      beforeId
    );
  } else {
    map.setLayoutProperty(OVERTURE_LAYER_ID, "visibility", "visible");
  }
}

export interface MapCoreProps {
  center?: [number, number];
  zoom?: number;
  minZoom?: number;
  maxZoom?: number;
  basemapStyle?: OpenFreeMapStyleType;
  showOvertureBuildings?: boolean;
  attributionVariant?: "default" | "bottom-center";
  className?: string;
  style?: React.CSSProperties;
  children?: React.ReactNode;
  onMapReady?: (map: maplibregl.Map) => void;
  onMapClick?: (coords: { lat: number; lng: number }) => void;
  scrollWheelZoom?: boolean;
}

/**
 * Komponen Inti MapLibre GL JS (WebGL 60fps + OpenFreeMap + Overture Maps Kota Bogor).
 * Dirancang seringan mungkin: tanpa rotasi/pitch 3D berat, zero overdraw bangunan, dan cache tile lokal.
 */
export function MapCore({
  center = BOGOR_COORDINATES.center,
  zoom = BOGOR_COORDINATES.defaultZoom,
  minZoom = BOGOR_COORDINATES.minZoom,
  maxZoom = BOGOR_COORDINATES.maxZoom,
  basemapStyle = "bright",
  showOvertureBuildings = true,
  attributionVariant = "default",
  className = "w-full h-full",
  style,
  children,
  onMapReady,
  onMapClick,
  scrollWheelZoom = true,
}: MapCoreProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapInstance, setMapInstance] = useState<maplibregl.Map | null>(null);
  const [isStyleReady, setIsStyleReady] = useState(false);
  const [styleRevision, setStyleRevision] = useState(0);

  const onMapReadyRef = useRef(onMapReady);
  const onMapClickRef = useRef(onMapClick);
  const showBuildingsRef = useRef(showOvertureBuildings);
  const currentStyleRef = useRef<OpenFreeMapStyleType>(basemapStyle);

  useEffect(() => {
    onMapReadyRef.current = onMapReady;
    onMapClickRef.current = onMapClick;
    showBuildingsRef.current = showOvertureBuildings;
  }, [onMapReady, onMapClick, showOvertureBuildings]);

  useEffect(() => {
    if (!containerRef.current) return;

    ensureMapLibreRuntime();

    const styleUrl = OPENFREEMAP_STYLES[basemapStyle]?.url || OPENFREEMAP_STYLES.bright.url;
    currentStyleRef.current = basemapStyle;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: styleUrl,
      center: [center[1], center[0]],
      zoom,
      minZoom,
      maxZoom,
      maxBounds: [
        [106.68, -6.72],
        [106.90, -6.46],
      ],
      attributionControl:
        attributionVariant === "bottom-center" ? { compact: false } : { compact: true },
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      fadeDuration: 0,
      maxTileCacheSize: 128,
      refreshExpiredTiles: false,
      scrollZoom: scrollWheelZoom,
      // Keep simple 2D pan/zoom behavior for instant responsiveness
      bearingSnap: 0,
    });

    map.touchZoomRotate.disableRotation();

    mapRef.current = map;
    setMapInstance(map);

    const handleStyleLoad = () => {
      syncOvertureBuildingsLayer(map, showBuildingsRef.current);
      setIsStyleReady(true);
      setStyleRevision((prev) => prev + 1);
    };

    const handleLoad = () => {
      syncOvertureBuildingsLayer(map, showBuildingsRef.current);
      setIsStyleReady(true);
      if (onMapReadyRef.current) {
        onMapReadyRef.current(map);
      }
    };

    const handleClick = (e: maplibregl.MapMouseEvent) => {
      const origEvent = e.originalEvent as unknown as { _rintikMarkerClicked?: boolean } | undefined;
      if (origEvent?._rintikMarkerClicked) return;

      // Abaikan klik peta jika tepat mengenai pin interaktif WebGL
      const activeLayers = INTERACTIVE_PIN_LAYERS.filter((id) => Boolean(map.getLayer(id)));
      if (activeLayers.length > 0) {
        const hitFeatures = map.queryRenderedFeatures(e.point, { layers: activeLayers });
        if (hitFeatures.length > 0) return;
      }

      if (onMapClickRef.current) {
        onMapClickRef.current({ lat: e.lngLat.lat, lng: e.lngLat.lng });
      }
    };

    map.on("style.load", handleStyleLoad);
    map.on("load", handleLoad);
    map.on("click", handleClick);

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      resizeObserver.disconnect();
      map.off("style.load", handleStyleLoad);
      map.off("load", handleLoad);
      map.off("click", handleClick);
      map.remove();
      mapRef.current = null;
      setMapInstance(null);
    };
    // Init sekali saja; perubahan style/buildings dihandle terpisah di bawah
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Switch basemap OpenFreeMap (Bright <-> Liberty) tanpa recreate instance map
  useEffect(() => {
    const map = mapRef.current;
    if (!map || currentStyleRef.current === basemapStyle) return;
    currentStyleRef.current = basemapStyle;
    setIsStyleReady(false);
    const styleUrl = OPENFREEMAP_STYLES[basemapStyle]?.url || OPENFREEMAP_STYLES.bright.url;
    map.setStyle(styleUrl);
  }, [basemapStyle]);

  // Toggle visibilitas layer bangunan Overture Maps
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !isStyleReady) return;
    syncOvertureBuildingsLayer(map, showOvertureBuildings);
  }, [showOvertureBuildings, isStyleReady, styleRevision]);

  const contextValue: MapCoreContextValue = {
    map: mapInstance,
    isStyleReady,
    styleRevision,
    getFirstSymbolLayerId: () => (mapInstance ? findFirstSymbolLayerId(mapInstance) : undefined),
  };

  return (
    <MapCoreContext.Provider value={contextValue}>
      <div
        className={`relative ${
          attributionVariant === "bottom-center" ? "rintik-attrib-bottom-center" : ""
        } ${className}`}
        style={style}
      >
        <div ref={containerRef} className="w-full h-full z-0" />
        {children}
      </div>
    </MapCoreContext.Provider>
  );
}

export default MapCore;
