"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { FeatureCollection, Feature, Geometry, Point } from "geojson";
import { useMapLibre } from "./MapLibreCore";
import {
  registerMapLibrePinSprites,
  SCHOOL_SPRITE_ID,
} from "./MapLibrePinSprites";
import { isRegionMatch } from "@/lib/constants";

/**
 * Cache in-memory untuk menyimpan GeoJSON yang sudah dimuat agar tidak fetch berulang kali
 */
const geojsonMemoryCache: Record<string, FeatureCollection> = {};

const WILAYAH_SOURCE_ID = "rintik-wilayah-source";
const WILAYAH_FILL_ID = "rintik-wilayah-fill";
const WILAYAH_LINE_ID = "rintik-wilayah-line";

const HIGHLIGHT_SOURCE_ID = "rintik-highlight-source";
const HIGHLIGHT_FILL_ID = "rintik-highlight-fill";
const HIGHLIGHT_LINE_ID = "rintik-highlight-line";

const JALAN_SOURCE_ID = "rintik-jalan-source";
const JALAN_LINE_ID = "rintik-jalan-line";

const PERMUKIMAN_SOURCE_ID = "rintik-permukiman-source";
const PERMUKIMAN_FILL_ID = "rintik-permukiman-fill";
const PERMUKIMAN_LINE_ID = "rintik-permukiman-line";

const SEKOLAH_SOURCE_ID = "rintik-sekolah-source";
export const SEKOLAH_LAYER_ID = "rintik-sekolah-pins-layer";

const EMPTY_FC: FeatureCollection = { type: "FeatureCollection", features: [] };

export interface MapGeoJSONLayersProps {
  showWilayah?: boolean;
  showJalan?: boolean;
  showPermukiman?: boolean;
  showSekolah?: boolean;
  selectedKecamatan?: string;
  selectedKelurahan?: string;
  fitOnSelect?: boolean;
  onWilayahLoaded?: (data: FeatureCollection) => void;
  onSchoolClick?: (school: Feature<Geometry>) => void;
  bufferCenter?: { lat: number; lng: number } | null;
  bufferRadiusMeters?: number | null;
  onlyShowSekolahInBuffer?: boolean;
}

function calculateDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function computeGeoJSONBounds(features: Feature[]): [[number, number], [number, number]] | null {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;

  const walk = (coords: unknown) => {
    if (!Array.isArray(coords) || coords.length === 0) return;
    if (typeof coords[0] === "number" && typeof coords[1] === "number") {
      const lng = coords[0];
      const lat = coords[1];
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    } else {
      for (const item of coords) walk(item);
    }
  };

  for (const f of features) {
    if (f.geometry && "coordinates" in f.geometry) {
      walk(f.geometry.coordinates);
    }
  }

  if (!Number.isFinite(minLng)) return null;
  return [
    [minLng, minLat],
    [maxLng, maxLat],
  ];
}

async function fetchGeoJson(url: string, fallbackUrl?: string): Promise<FeatureCollection | null> {
  if (geojsonMemoryCache[url]) {
    return geojsonMemoryCache[url];
  }

  try {
    const res = await fetch(url);
    if (res.ok) {
      const json = (await res.json()) as FeatureCollection;
      geojsonMemoryCache[url] = json;
      return json;
    }
  } catch (err) {
    console.warn(`Gagal memuat ${url}:`, err);
  }

  if (fallbackUrl) {
    try {
      const fallbackRes = await fetch(fallbackUrl);
      if (fallbackRes.ok) {
        const json = (await fallbackRes.json()) as FeatureCollection;
        geojsonMemoryCache[url] = json;
        return json;
      }
    } catch (err) {
      console.warn(`Gagal memuat fallback ${fallbackUrl}:`, err);
    }
  }

  return null;
}

/**
 * Komponen Layer Spasial GeoJSON GPU WebGL MapLibre:
 * 1. Batas Wilayah Administrasi Kota Bogor (di bawah label)
 * 2. Highlight Poligon Garis Putus-putus Biru (Kecamatan / Kelurahan) + Auto FitBounds
 * 3. Jaringan Jalan Kota Bogor (lazy-load saat toggle aktif)
 * 4. Poligon Area Permukiman (lazy-load saat toggle aktif)
 * 5. Titik Fasilitas Sekolah / Kampus (WebGL Sprite Layer + Popup)
 */
export function MapGeoJSONLayers({
  showWilayah = true,
  showJalan = false,
  showPermukiman = false,
  showSekolah = true,
  selectedKecamatan = "Semua",
  selectedKelurahan = "Semua",
  fitOnSelect = true,
  onWilayahLoaded,
  onSchoolClick,
  bufferCenter,
  bufferRadiusMeters,
  onlyShowSekolahInBuffer = false,
}: MapGeoJSONLayersProps) {
  const { map, isStyleReady, styleRevision, getFirstSymbolLayerId } = useMapLibre();

  const [wilayahData, setWilayahData] = useState<FeatureCollection | null>(null);
  const [jalanData, setJalanData] = useState<FeatureCollection | null>(null);
  const [permukimanData, setPermukimanData] = useState<FeatureCollection | null>(null);
  const [sekolahData, setSekolahData] = useState<FeatureCollection | null>(null);

  const sekolahByIdRef = useRef<Map<string, Feature<Geometry>>>(new Map());
  const schoolPopupRef = useRef<maplibregl.Popup | null>(null);
  const onWilayahLoadedRef = useRef(onWilayahLoaded);
  const onSchoolClickRef = useRef(onSchoolClick);
  const bufferCenterRef = useRef(bufferCenter);
  const hasUserSelectedRegionRef = useRef(false);

  useEffect(() => {
    onWilayahLoadedRef.current = onWilayahLoaded;
    onSchoolClickRef.current = onSchoolClick;
    bufferCenterRef.current = bufferCenter;
  }, [onWilayahLoaded, onSchoolClick, bufferCenter]);

  // 1. Muat Wilayah Administrasi Kota Bogor
  useEffect(() => {
    if (!showWilayah || wilayahData) return;

    let isMounted = true;
    fetchGeoJson("/data/ADMINISTRASIDESA_AR_25K_KotaBogor.geojson", "/api/layers/wilayah").then(
      (data) => {
        if (isMounted && data) {
          setWilayahData(data);
          onWilayahLoadedRef.current?.(data);
        }
      }
    );

    return () => {
      isMounted = false;
    };
  }, [showWilayah, wilayahData]);

  // Render Base Wilayah Layer di GPU MapLibre (di bawah label basemap)
  useEffect(() => {
    if (!map || !isStyleReady) return;

    if (!showWilayah || !wilayahData) {
      if (map.getLayer(WILAYAH_FILL_ID)) map.setLayoutProperty(WILAYAH_FILL_ID, "visibility", "none");
      if (map.getLayer(WILAYAH_LINE_ID)) map.setLayoutProperty(WILAYAH_LINE_ID, "visibility", "none");
      return;
    }

    if (!map.getSource(WILAYAH_SOURCE_ID)) {
      map.addSource(WILAYAH_SOURCE_ID, {
        type: "geojson",
        data: wilayahData,
        tolerance: 0.6,
      });
    }

    const beforeId = getFirstSymbolLayerId();

    if (!map.getLayer(WILAYAH_FILL_ID)) {
      map.addLayer(
        {
          id: WILAYAH_FILL_ID,
          type: "fill",
          source: WILAYAH_SOURCE_ID,
          paint: {
            "fill-color": "#38bdf8",
            "fill-opacity": 0.04,
          },
        },
        beforeId
      );
    } else {
      map.setLayoutProperty(WILAYAH_FILL_ID, "visibility", "visible");
    }

    if (!map.getLayer(WILAYAH_LINE_ID)) {
      map.addLayer(
        {
          id: WILAYAH_LINE_ID,
          type: "line",
          source: WILAYAH_SOURCE_ID,
          paint: {
            "line-color": "#1e293b",
            "line-width": 1.6,
            "line-opacity": 0.75,
          },
        },
        beforeId
      );
    } else {
      map.setLayoutProperty(WILAYAH_LINE_ID, "visibility", "visible");
    }
  }, [map, isStyleReady, showWilayah, wilayahData, styleRevision, getFirstSymbolLayerId]);

  // 2. Highlight Poligon (Kecamatan / Kelurahan) dengan Garis Putus-putus Biru
  useEffect(() => {
    if (!map || !isStyleReady) return;

    const isAllKec = !selectedKecamatan || selectedKecamatan === "Semua";
    const isAllKel = !selectedKelurahan || selectedKelurahan === "Semua";

    if (!isAllKec || !isAllKel) {
      hasUserSelectedRegionRef.current = true;
    }

    if (!wilayahData?.features || (isAllKec && isAllKel)) {
      const src = map.getSource(HIGHLIGHT_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
      if (src) src.setData(EMPTY_FC);

      if (fitOnSelect && hasUserSelectedRegionRef.current && wilayahData?.features) {
        const bounds = computeGeoJSONBounds(wilayahData.features);
        if (bounds) {
          map.fitBounds(bounds, { padding: 28, duration: 600 });
        }
      }
      return;
    }

    const matchingFeatures = wilayahData.features.filter((f) => {
      const p = (f.properties || {}) as Record<string, unknown>;
      const fKec = String(
        p.nama_kecamatan || p.kecamatan || p.WADMKC || p.KECAMATAN || p.Kecamatan || p.NAMOBJ || ""
      ).trim();
      const fKel = String(
        p.nama_kelurahan || p.kelurahan || p.WADMKD || p.KELURAHAN || p.Kelurahan || p.DESA || p.desa || ""
      ).trim();

      const matchKec = isAllKec || isRegionMatch(fKec, selectedKecamatan);
      const matchKel = isAllKel || isRegionMatch(fKel, selectedKelurahan);

      if (!isAllKel) return matchKel;
      if (!isAllKec) return matchKec;
      return false;
    });

    const fc: FeatureCollection = {
      type: "FeatureCollection",
      features: matchingFeatures,
    };

    if (!map.getSource(HIGHLIGHT_SOURCE_ID)) {
      map.addSource(HIGHLIGHT_SOURCE_ID, { type: "geojson", data: fc });
    } else {
      (map.getSource(HIGHLIGHT_SOURCE_ID) as maplibregl.GeoJSONSource).setData(fc);
    }

    const beforeId = getFirstSymbolLayerId();

    if (!map.getLayer(HIGHLIGHT_FILL_ID)) {
      map.addLayer(
        {
          id: HIGHLIGHT_FILL_ID,
          type: "fill",
          source: HIGHLIGHT_SOURCE_ID,
          paint: {
            "fill-color": "#38bdf8",
            "fill-opacity": 0.22,
          },
        },
        beforeId
      );
    }

    if (!map.getLayer(HIGHLIGHT_LINE_ID)) {
      map.addLayer(
        {
          id: HIGHLIGHT_LINE_ID,
          type: "line",
          source: HIGHLIGHT_SOURCE_ID,
          paint: {
            "line-color": "#0284c7",
            "line-width": 3.5,
            "line-dasharray": [2, 2],
          },
        },
        beforeId
      );
    }

    if (fitOnSelect && matchingFeatures.length > 0) {
      const bounds = computeGeoJSONBounds(matchingFeatures);
      if (bounds) {
        map.fitBounds(bounds, {
          padding: 40,
          maxZoom: 15.2,
          duration: 750,
        });
      }
    }
  }, [map, isStyleReady, wilayahData, selectedKecamatan, selectedKelurahan, fitOnSelect, styleRevision, getFirstSymbolLayerId]);

  // 3. Jaringan Jalan Kota Bogor (Lazy-load hanya saat toggle aktif)
  useEffect(() => {
    if (!showJalan || jalanData) return;
    let isMounted = true;
    fetchGeoJson("/data/jalan_kota_bogor_final.geojson", "/api/layers/jalan").then((data) => {
      if (isMounted && data) setJalanData(data);
    });
    return () => {
      isMounted = false;
    };
  }, [showJalan, jalanData]);

  useEffect(() => {
    if (!map || !isStyleReady) return;

    if (!showJalan || !jalanData) {
      if (map.getLayer(JALAN_LINE_ID)) map.setLayoutProperty(JALAN_LINE_ID, "visibility", "none");
      return;
    }

    if (!map.getSource(JALAN_SOURCE_ID)) {
      map.addSource(JALAN_SOURCE_ID, {
        type: "geojson",
        data: jalanData,
        tolerance: 0.6,
      });
    }

    if (!map.getLayer(JALAN_LINE_ID)) {
      map.addLayer(
        {
          id: JALAN_LINE_ID,
          type: "line",
          source: JALAN_SOURCE_ID,
          paint: {
            "line-color": "#64748b",
            "line-width": 1.6,
            "line-opacity": 0.7,
          },
        },
        getFirstSymbolLayerId()
      );
    } else {
      map.setLayoutProperty(JALAN_LINE_ID, "visibility", "visible");
    }
  }, [map, isStyleReady, showJalan, jalanData, styleRevision, getFirstSymbolLayerId]);

  // 4. Poligon Area Permukiman (Lazy-load hanya saat toggle aktif + simplifikasi otomatis)
  useEffect(() => {
    if (!showPermukiman || permukimanData) return;
    let isMounted = true;
    fetchGeoJson(
      "/data/permukiman_kota_bogor_final(Multipolygon).geojson",
      "/api/layers/permukiman"
    ).then((data) => {
      if (isMounted && data) setPermukimanData(data);
    });
    return () => {
      isMounted = false;
    };
  }, [showPermukiman, permukimanData]);

  useEffect(() => {
    if (!map || !isStyleReady) return;

    if (!showPermukiman || !permukimanData) {
      if (map.getLayer(PERMUKIMAN_FILL_ID)) map.setLayoutProperty(PERMUKIMAN_FILL_ID, "visibility", "none");
      if (map.getLayer(PERMUKIMAN_LINE_ID)) map.setLayoutProperty(PERMUKIMAN_LINE_ID, "visibility", "none");
      return;
    }

    if (!map.getSource(PERMUKIMAN_SOURCE_ID)) {
      map.addSource(PERMUKIMAN_SOURCE_ID, {
        type: "geojson",
        data: permukimanData,
        tolerance: 0.8,
      });
    }

    const beforeId = getFirstSymbolLayerId();

    if (!map.getLayer(PERMUKIMAN_FILL_ID)) {
      map.addLayer(
        {
          id: PERMUKIMAN_FILL_ID,
          type: "fill",
          source: PERMUKIMAN_SOURCE_ID,
          paint: {
            "fill-color": "#ca8a04",
            "fill-opacity": 0.16,
          },
        },
        beforeId
      );
    } else {
      map.setLayoutProperty(PERMUKIMAN_FILL_ID, "visibility", "visible");
    }

    if (!map.getLayer(PERMUKIMAN_LINE_ID)) {
      map.addLayer(
        {
          id: PERMUKIMAN_LINE_ID,
          type: "line",
          source: PERMUKIMAN_SOURCE_ID,
          paint: {
            "line-color": "#ca8a04",
            "line-width": 1,
          },
        },
        beforeId
      );
    } else {
      map.setLayoutProperty(PERMUKIMAN_LINE_ID, "visibility", "visible");
    }
  }, [map, isStyleReady, showPermukiman, permukimanData, styleRevision, getFirstSymbolLayerId]);

  // 5. Titik Fasilitas Sekolah / Kampus
  useEffect(() => {
    if (!showSekolah || sekolahData) return;
    let isMounted = true;
    fetchGeoJson("/data/sekolah_kota_bogor_final.geojson", "/api/layers/sekolah").then((data) => {
      if (isMounted && data) setSekolahData(data);
    });
    return () => {
      isMounted = false;
    };
  }, [showSekolah, sekolahData]);

  const { sekolahGeoJSON, sekolahLookup } = useMemo<{
    sekolahGeoJSON: FeatureCollection<Point>;
    sekolahLookup: Map<string, Feature<Geometry>>;
  }>(() => {
    const mapLookup = new Map<string, Feature<Geometry>>();

    if (!showSekolah || !sekolahData?.features) {
      return {
        sekolahGeoJSON: { type: "FeatureCollection", features: [] },
        sekolahLookup: mapLookup,
      };
    }

    if (onlyShowSekolahInBuffer && (!bufferCenter || !bufferRadiusMeters || bufferRadiusMeters <= 0)) {
      return {
        sekolahGeoJSON: { type: "FeatureCollection", features: [] },
        sekolahLookup: mapLookup,
      };
    }

    const features: Feature<Point>[] = [];
    sekolahData.features.forEach((feature, idx) => {
      if (!feature.geometry || feature.geometry.type !== "Point") return;
      const coords = (feature.geometry as Point).coordinates;
      if (!coords || coords.length < 2) return;
      const [lng, lat] = coords;
      if (typeof lat !== "number" || typeof lng !== "number") return;

      if (onlyShowSekolahInBuffer && bufferCenter && bufferRadiusMeters && bufferRadiusMeters > 0) {
        const dist = calculateDistanceMeters(bufferCenter.lat, bufferCenter.lng, lat, lng);
        if (dist > bufferRadiusMeters) return;
      }

      const id = `school-${idx}`;
      mapLookup.set(id, feature);
      features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: [lng, lat] },
        properties: { id },
      });
    });

    return {
      sekolahGeoJSON: { type: "FeatureCollection", features },
      sekolahLookup: mapLookup,
    };
  }, [showSekolah, sekolahData, onlyShowSekolahInBuffer, bufferCenter, bufferRadiusMeters]);

  const sekolahGeoJSONRef = useRef(sekolahGeoJSON);

  useEffect(() => {
    sekolahByIdRef.current = sekolahLookup;
    sekolahGeoJSONRef.current = sekolahGeoJSON;
  }, [sekolahLookup, sekolahGeoJSON]);

  // Setup source, symbol layer, dan klik popup sekolah
  useEffect(() => {
    if (!map || !isStyleReady) return;

    registerMapLibrePinSprites(map);

    if (!map.getSource(SEKOLAH_SOURCE_ID)) {
      map.addSource(SEKOLAH_SOURCE_ID, {
        type: "geojson",
        data: sekolahGeoJSONRef.current,
      });
    } else {
      (map.getSource(SEKOLAH_SOURCE_ID) as maplibregl.GeoJSONSource).setData(sekolahGeoJSONRef.current);
    }

    const beforeUmkm = map.getLayer("rintik-umkm-pins-layer") ? "rintik-umkm-pins-layer" : undefined;

    if (!map.getLayer(SEKOLAH_LAYER_ID)) {
      map.addLayer(
        {
          id: SEKOLAH_LAYER_ID,
          type: "symbol",
          source: SEKOLAH_SOURCE_ID,
          layout: {
            "icon-image": SCHOOL_SPRITE_ID,
            "icon-anchor": "center",
            "icon-allow-overlap": true,
            "icon-ignore-placement": true,
          },
        },
        beforeUmkm
      );
    }

    const handleSchoolClick = (e: maplibregl.MapLayerMouseEvent) => {
      const featId = e.features?.[0]?.properties?.id ? String(e.features[0].properties.id) : null;
      if (!featId) return;
      const feature = sekolahByIdRef.current.get(featId);
      if (!feature || feature.geometry.type !== "Point") return;

      const [lng, lat] = (feature.geometry as Point).coordinates;
      const p = (feature.properties || {}) as Record<string, unknown>;
      const namaSekolah = String(p.nama || p.nama_sekolah || p.name || "Fasilitas Pendidikan");
      const jenjang = String(p.tingkat || p.jenjang || p.kategori || "Sekolah / Kampus");

      let bufferDistInfo = "";
      if (bufferCenterRef.current) {
        const d = Math.round(
          calculateDistanceMeters(bufferCenterRef.current.lat, bufferCenterRef.current.lng, lat, lng)
        );
        bufferDistInfo = `
          <div style="font-size:12px; color:#059669; font-weight:700; margin-top:4px; display:flex; align-items:center; gap:4px;">
            <span>Jarak di dalam buffer: ± ${d >= 1000 ? `${(d / 1000).toFixed(1)} KM` : `${d} m`}</span>
          </div>
        `;
      }

      if (schoolPopupRef.current) {
        schoolPopupRef.current.remove();
      }

      const popup = new maplibregl.Popup({ offset: 14, maxWidth: "280px" })
        .setLngLat([lng, lat])
        .setHTML(`
          <div style="font-size:14px; padding:4px; font-family:var(--font-sans); line-height:1.4;">
            <div style="font-size:11px; font-weight:800; color:#059669; text-transform:uppercase; letter-spacing:0.025em;">
              ${jenjang}
            </div>
            <div style="font-size:14px; font-weight:700; color:#0f172a; margin-top:2px;">
              ${namaSekolah}
            </div>
            ${bufferDistInfo}
            <div style="font-size:11px; color:#64748b; margin-top:3px;">
              Potensi Pasar Pelajar dan Mahasiswa
            </div>
          </div>
        `)
        .addTo(map);

      schoolPopupRef.current = popup;
      onSchoolClickRef.current?.(feature);
    };

    const handleEnter = () => {
      map.getCanvas().style.cursor = "pointer";
    };
    const handleLeave = () => {
      map.getCanvas().style.cursor = "";
    };

    map.on("click", SEKOLAH_LAYER_ID, handleSchoolClick);
    map.on("mouseenter", SEKOLAH_LAYER_ID, handleEnter);
    map.on("mouseleave", SEKOLAH_LAYER_ID, handleLeave);

    return () => {
      try {
        map.off("click", SEKOLAH_LAYER_ID, handleSchoolClick);
        map.off("mouseenter", SEKOLAH_LAYER_ID, handleEnter);
        map.off("mouseleave", SEKOLAH_LAYER_ID, handleLeave);
        if (schoolPopupRef.current) {
          schoolPopupRef.current.remove();
          schoolPopupRef.current = null;
        }
        if (map.getStyle()) {
          if (map.getLayer(SEKOLAH_LAYER_ID)) map.removeLayer(SEKOLAH_LAYER_ID);
          if (map.getSource(SEKOLAH_SOURCE_ID)) map.removeSource(SEKOLAH_SOURCE_ID);
        }
      } catch {
        // noop
      }
    };
  }, [map, isStyleReady, styleRevision]);

  useEffect(() => {
    if (!map || !isStyleReady) return;
    const src = map.getSource(SEKOLAH_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(sekolahGeoJSON);
    if (schoolPopupRef.current && (!showSekolah || sekolahGeoJSON.features.length === 0)) {
      schoolPopupRef.current.remove();
      schoolPopupRef.current = null;
    }
  }, [map, isStyleReady, sekolahGeoJSON, showSekolah, styleRevision]);

  return null;
}

export default MapGeoJSONLayers;
