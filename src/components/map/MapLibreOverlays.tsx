"use client";

import React, { useEffect, useMemo, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { Feature, LineString, Polygon } from "geojson";
import { useMapLibre } from "./MapLibreCore";
import { CANDIDATE_PIN_HTML, USER_DOT_PIN_HTML } from "./MapCustomPins";

/**
 * Buat GeoJSON Polygon lingkaran geodesik 64 segmen dari koordinat [lat, lng] & radius meter.
 */
function buildGeodesicCircleGeoJSON(
  centerLat: number,
  centerLng: number,
  radiusMeters: number,
  steps: number = 64
): Feature<Polygon> {
  const earthRadius = 6371008.8;
  const angularDist = radiusMeters / earthRadius;
  const latRad = (centerLat * Math.PI) / 180;
  const lngRad = (centerLng * Math.PI) / 180;

  const ring: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const bearing = (2 * Math.PI * i) / steps;
    const pLat = Math.asin(
      Math.sin(latRad) * Math.cos(angularDist) +
        Math.cos(latRad) * Math.sin(angularDist) * Math.cos(bearing)
    );
    const pLng =
      lngRad +
      Math.atan2(
        Math.sin(bearing) * Math.sin(angularDist) * Math.cos(latRad),
        Math.cos(angularDist) - Math.sin(latRad) * Math.sin(pLat)
      );
    ring.push([(pLng * 180) / Math.PI, (pLat * 180) / Math.PI]);
  }

  return {
    type: "Feature",
    properties: {},
    geometry: {
      type: "Polygon",
      coordinates: [ring],
    },
  };
}

export interface MapLibreCircleProps {
  id?: string;
  center: [number, number]; // [lat, lng]
  radius: number; // meter
  color: string;
  weight?: number;
  dashArray?: number[];
  fillColor?: string;
  fillOpacity?: number;
}

/**
 * Lingkaran Buffer/Radius Geodesik berbasis GPU MapLibre (0ms update saat slider digeser).
 */
export const MapLibreCircle = React.memo(function MapLibreCircle({
  id = "default",
  center,
  radius,
  color,
  weight = 2,
  dashArray = [3, 3],
  fillColor,
  fillOpacity = 0.12,
}: MapLibreCircleProps) {
  const { map, isStyleReady, styleRevision } = useMapLibre();
  const sourceId = `rintik-circle-src-${id}`;
  const fillLayerId = `rintik-circle-fill-${id}`;
  const lineLayerId = `rintik-circle-line-${id}`;

  const geojson = useMemo(
    () => buildGeodesicCircleGeoJSON(center[0], center[1], Math.max(1, radius)),
    [center, radius]
  );
  const geojsonRef = useRef(geojson);

  useEffect(() => {
    geojsonRef.current = geojson;
  }, [geojson]);

  useEffect(() => {
    if (!map || !isStyleReady) return;

    if (!map.getSource(sourceId)) {
      map.addSource(sourceId, { type: "geojson", data: geojsonRef.current });
    } else {
      (map.getSource(sourceId) as maplibregl.GeoJSONSource).setData(geojsonRef.current);
    }

    const beforeLayer = map.getLayer("rintik-sekolah-pins-layer")
      ? "rintik-sekolah-pins-layer"
      : map.getLayer("rintik-umkm-pins-layer")
        ? "rintik-umkm-pins-layer"
        : undefined;

    if (!map.getLayer(fillLayerId)) {
      map.addLayer(
        {
          id: fillLayerId,
          type: "fill",
          source: sourceId,
          paint: {
            "fill-color": fillColor || color,
            "fill-opacity": fillOpacity,
          },
        },
        beforeLayer
      );
    }

    if (!map.getLayer(lineLayerId)) {
      map.addLayer(
        {
          id: lineLayerId,
          type: "line",
          source: sourceId,
          paint: {
            "line-color": color,
            "line-width": weight,
            "line-dasharray": dashArray,
          },
        },
        beforeLayer
      );
    }

    return () => {
      try {
        if (map.getStyle()) {
          if (map.getLayer(lineLayerId)) map.removeLayer(lineLayerId);
          if (map.getLayer(fillLayerId)) map.removeLayer(fillLayerId);
          if (map.getSource(sourceId)) map.removeSource(sourceId);
        }
      } catch {
        // noop
      }
    };
  }, [map, isStyleReady, styleRevision, sourceId, fillLayerId, lineLayerId, color, fillColor, fillOpacity, weight, dashArray]);

  useEffect(() => {
    if (!map || !isStyleReady) return;
    const src = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(geojson);
  }, [map, isStyleReady, sourceId, geojson, styleRevision]);

  useEffect(() => {
    if (!map || !isStyleReady || !map.getLayer(fillLayerId)) return;
    map.setPaintProperty(fillLayerId, "fill-opacity", fillOpacity);
  }, [map, isStyleReady, fillLayerId, fillOpacity, styleRevision]);

  return null;
});

export interface MapLibreUserMarkerProps {
  position: [number, number]; // [lat, lng]
}

/**
 * Marker Titik Biru Lokasi Pengguna.
 */
export const MapLibreUserMarker = React.memo(function MapLibreUserMarker({
  position,
}: MapLibreUserMarkerProps) {
  const { map, styleRevision } = useMapLibre();
  const markerRef = useRef<maplibregl.Marker | null>(null);

  useEffect(() => {
    if (!map) return;
    const el = document.createElement("div");
    el.innerHTML = USER_DOT_PIN_HTML;
    el.style.pointerEvents = "none";

    const marker = new maplibregl.Marker({ element: el, anchor: "center" })
      .setLngLat([position[1], position[0]])
      .addTo(map);
    markerRef.current = marker;

    return () => {
      marker.remove();
      if (markerRef.current === marker) markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, styleRevision]);

  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.setLngLat([position[1], position[0]]);
    }
  }, [position]);

  return null;
});

export interface MapLibreCandidateMarkerProps {
  position: [number, number]; // [lat, lng]
  draggable?: boolean;
  title?: string;
  onDragEnd?: (coords: { lat: number; lng: number }) => boolean | void;
}

/**
 * Marker Titik Kandidat Usaha (Amber Store Pin) yang dapat digeser (draggable).
 * Jika onDragEnd mengembalikan `false`, marker otomatis kembali ke posisi valid terakhir.
 */
export const MapLibreCandidateMarker = React.memo(function MapLibreCandidateMarker({
  position,
  draggable = true,
  title = "Geser untuk memindahkan titik kandidat",
  onDragEnd,
}: MapLibreCandidateMarkerProps) {
  const { map, styleRevision } = useMapLibre();
  const markerRef = useRef<maplibregl.Marker | null>(null);
  const positionRef = useRef(position);
  const onDragEndRef = useRef(onDragEnd);

  useEffect(() => {
    positionRef.current = position;
    onDragEndRef.current = onDragEnd;
  }, [position, onDragEnd]);

  useEffect(() => {
    if (!map) return;
    const el = document.createElement("div");
    el.innerHTML = CANDIDATE_PIN_HTML;
    el.title = title;
    el.style.zIndex = "25";

    const marker = new maplibregl.Marker({
      element: el,
      anchor: "bottom",
      draggable,
    })
      .setLngLat([positionRef.current[1], positionRef.current[0]])
      .addTo(map);

    const handleDragEnd = () => {
      const lngLat = marker.getLngLat();
      if (onDragEndRef.current) {
        const accepted = onDragEndRef.current({ lat: lngLat.lat, lng: lngLat.lng });
        if (accepted === false) {
          marker.setLngLat([positionRef.current[1], positionRef.current[0]]);
        }
      }
    };

    marker.on("dragend", handleDragEnd);
    markerRef.current = marker;

    return () => {
      marker.off("dragend", handleDragEnd);
      marker.remove();
      if (markerRef.current === marker) markerRef.current = null;
    };
  }, [map, draggable, title, styleRevision]);

  useEffect(() => {
    if (markerRef.current) {
      markerRef.current.setLngLat([position[1], position[0]]);
    }
  }, [position]);

  return null;
});

export interface MapLibreRouteLayerProps {
  coordinates: [number, number][]; // [lat, lng][] dari OSRM service
  isFallback?: boolean;
}

const ROUTE_SOURCE_ID = "rintik-route-source";
const ROUTE_CASING_LAYER_ID = "rintik-route-casing";
const ROUTE_LAYER_ID = "rintik-route-line";

/**
 * Layer Garis Rute Navigasi OSRM berbasis GPU MapLibre (#C62828 dengan casing putih).
 */
export const MapLibreRouteLayer = React.memo(function MapLibreRouteLayer({
  coordinates,
  isFallback = false,
}: MapLibreRouteLayerProps) {
  const { map, isStyleReady, styleRevision } = useMapLibre();
  const isFallbackRef = useRef(isFallback);

  const geojson = useMemo<Feature<LineString>>(
    () => ({
      type: "Feature",
      properties: {},
      geometry: {
        type: "LineString",
        coordinates: coordinates.map(([lat, lng]) => [lng, lat]),
      },
    }),
    [coordinates]
  );

  const geojsonRef = useRef(geojson);

  useEffect(() => {
    geojsonRef.current = geojson;
    isFallbackRef.current = isFallback;
  }, [geojson, isFallback]);

  useEffect(() => {
    if (!map || !isStyleReady) return;

    if (!map.getSource(ROUTE_SOURCE_ID)) {
      map.addSource(ROUTE_SOURCE_ID, { type: "geojson", data: geojsonRef.current });
    } else {
      (map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource).setData(geojsonRef.current);
    }

    const beforeLayer = map.getLayer("rintik-umkm-pins-layer") ? "rintik-umkm-pins-layer" : undefined;
    const fallback = isFallbackRef.current;

    if (!map.getLayer(ROUTE_CASING_LAYER_ID)) {
      map.addLayer(
        {
          id: ROUTE_CASING_LAYER_ID,
          type: "line",
          source: ROUTE_SOURCE_ID,
          layout: {
            "line-join": "round",
            "line-cap": "round",
          },
          paint: {
            "line-color": "#FFFFFF",
            "line-width": fallback ? 7 : 9,
            "line-opacity": 0.92,
          },
        },
        beforeLayer
      );
    }

    if (!map.getLayer(ROUTE_LAYER_ID)) {
      map.addLayer(
        {
          id: ROUTE_LAYER_ID,
          type: "line",
          source: ROUTE_SOURCE_ID,
          layout: {
            "line-join": "round",
            "line-cap": "round",
          },
          paint: {
            "line-color": "#C62828",
            "line-width": fallback ? 4 : 5,
            "line-opacity": fallback ? 0.88 : 0.95,
            ...(fallback ? { "line-dasharray": [2, 2] } : {}),
          },
        },
        beforeLayer
      );
    }

    return () => {
      try {
        if (map.getStyle()) {
          if (map.getLayer(ROUTE_LAYER_ID)) map.removeLayer(ROUTE_LAYER_ID);
          if (map.getLayer(ROUTE_CASING_LAYER_ID)) map.removeLayer(ROUTE_CASING_LAYER_ID);
          if (map.getSource(ROUTE_SOURCE_ID)) map.removeSource(ROUTE_SOURCE_ID);
        }
      } catch {
        // noop
      }
    };
  }, [map, isStyleReady, styleRevision]);

  useEffect(() => {
    if (!map || !isStyleReady) return;
    const src = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (src) src.setData(geojson);
  }, [map, isStyleReady, geojson, styleRevision]);

  useEffect(() => {
    if (!map || !isStyleReady) return;
    if (map.getLayer(ROUTE_CASING_LAYER_ID)) {
      map.setPaintProperty(ROUTE_CASING_LAYER_ID, "line-width", isFallback ? 7 : 9);
    }
    if (map.getLayer(ROUTE_LAYER_ID)) {
      map.setPaintProperty(ROUTE_LAYER_ID, "line-width", isFallback ? 4 : 5);
      map.setPaintProperty(ROUTE_LAYER_ID, "line-opacity", isFallback ? 0.88 : 0.95);
      map.setPaintProperty(ROUTE_LAYER_ID, "line-dasharray", isFallback ? [2, 2] : undefined);
    }
  }, [map, isStyleReady, isFallback, styleRevision]);

  return null;
});
