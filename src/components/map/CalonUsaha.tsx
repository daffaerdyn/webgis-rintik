"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import type * as maplibregl from "maplibre-gl";
import MapCore, {
  BOGOR_COORDINATES,
  type OpenFreeMapStyleType,
} from "./MapCore";
import GeoLayers from "./GeoLayers";
import PinLayer from "./PinLayer";
import {
  MapCandidateMarker,
  MapCircle,
  MapUserMarker,
} from "./Overlays";
import { MapRoutingService } from "./MapRoutingService";
import { loadMasterUmkm, isKoordinatKelurahan } from "@/lib/umkmData";
import {
  loadJalan,
  loadSekolah,
  nearestJalan,
  nearestSekolah,
  countSekolahInRadius,
  type JalanLine,
  type SekolahPoint,
} from "@/lib/proximity";
import type { UmkmItem } from "./PengunjungUI";
import CalonUsahaUI, {
  type AnalysisResultData,
} from "./CalonUsahaUI";

export function CalonUsaha() {
  const mapRef = useRef<maplibregl.Map | null>(null);

  // Master UMKM list untuk fallback analisis jika API backend terkendala
  const [masterUmkm, setMasterUmkm] = useState<UmkmItem[]>([]);

  // Geolocation Pengguna (Cek Lokasi Saya)
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>({
    lat: BOGOR_COORDINATES.center[0],
    lng: BOGOR_COORDINATES.center[1],
  });
  const [hasUserLocation, setHasUserLocation] = useState(false);

  // 3-Step Guided Workflow State
  const [currentStep, setCurrentStep] = useState<1 | 2 | 3>(1);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [candidatePoint, setCandidatePoint] = useState<{ lat: number; lng: number } | null>(null);
  const [radiusMeters, setRadiusMeters] = useState<number>(500);

  // Panel & Modal Toggles
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [isResultPanelOpen, setIsResultPanelOpen] = useState(false);
  const [guardrailWarning, setGuardrailWarning] = useState<string | null>(null);

  // Dataset objek pendukung untuk proximity analysis (PRD FR-17).
  // undefined = sedang dimuat, null = gagal dimuat (UI menampilkan "tidak dapat dihitung").
  const [sekolahData, setSekolahData] = useState<SekolahPoint[] | null | undefined>(undefined);
  const [jalanData, setJalanData] = useState<JalanLine[] | null | undefined>(undefined);

  // State untuk Panel Kiri UMKM Sejenis (Google Maps / Map Pengunjung style ss2)
  const [selectedCompetitor, setSelectedCompetitor] = useState<UmkmItem | null>(null);
  const [isLeftPanelOpen, setIsLeftPanelOpen] = useState(false);
  const [competitorSidebarState, setCompetitorSidebarState] = useState<"LIST" | "DETAIL">("DETAIL");

  // Layers Control State (Persis seperti Peta Pengunjung)
  const [isLayersOpen, setIsLayersOpen] = useState(false);
  const [showUmkm, setShowUmkm] = useState(true);
  const [showWilayah, setShowWilayah] = useState(true);
  const [showJalan, setShowJalan] = useState(false);
  const [showSekolah, setShowSekolah] = useState(true);
  const [showPermukiman, setShowPermukiman] = useState(false);
  const [showOvertureBuildings, setShowOvertureBuildings] = useState(true);
  const [basemapStyle, setBasemapStyle] = useState<OpenFreeMapStyleType>("bright");

  // Batas wilayah Kota Bogor (polygon rings) untuk validasi point-in-polygon presisi
  const bogorPolygonsRef = useRef<number[][][]>([]);

  // Zoom Actions (+ / -)
  const handleZoomIn = useCallback(() => {
    if (mapRef.current) mapRef.current.zoomIn({ duration: 220 });
  }, []);

  const handleZoomOut = useCallback(() => {
    if (mapRef.current) mapRef.current.zoomOut({ duration: 220 });
  }, []);

  // Geolocation Browser saat awal (serasi dengan Map Pengunjung)
  useEffect(() => {
    if (typeof window !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          if (lat >= -6.8 && lat <= -6.4 && lng >= 106.65 && lng <= 106.95) {
            setUserCoords({ lat, lng });
            setHasUserLocation(true);
          }
        },
        () => {},
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  }, []);

  // 1. Muat Master UMKM (dataset final 1.225, sumber yang sama dengan peta & statistik)
  //    serta dataset jalan & sekolah untuk proximity analysis.
  useEffect(() => {
    let isMounted = true;
    loadMasterUmkm()
      .then((items) => {
        if (isMounted) setMasterUmkm(items);
      })
      .catch((err) => console.warn("Gagal memuat dataset UMKM:", err));
    loadSekolah()
      .then((d) => {
        if (isMounted) setSekolahData(d);
      })
      .catch((err) => {
        console.warn("Gagal memuat dataset sekolah:", err);
        if (isMounted) setSekolahData(null);
      });
    loadJalan()
      .then((d) => {
        if (isMounted) setJalanData(d);
      })
      .catch((err) => {
        console.warn("Gagal memuat dataset jalan:", err);
        if (isMounted) setJalanData(null);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // 1b. Muat GeoJSON Batas Wilayah Kota Bogor untuk validasi point-in-polygon presisi
  useEffect(() => {
    async function loadBoundary() {
      try {
        const res = await fetch("/data/ADMINISTRASIDESA_AR_25K_KotaBogor.geojson");
        if (res.ok) {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const json = await res.json() as any;
          if (json.features && Array.isArray(json.features)) {
            const rings: number[][][] = [];
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            json.features.forEach((f: any) => {
              const g = f.geometry;
              if (g?.type === "Polygon") {
                rings.push(g.coordinates[0]); // outer ring only
              } else if (g?.type === "MultiPolygon") {
                // eslint-disable-next-line @typescript-eslint/no-explicit-any
                g.coordinates.forEach((poly: any) => rings.push(poly[0]));
              }
            });
            bogorPolygonsRef.current = rings;
          }
        }
      } catch (err) {
        console.warn("Gagal memuat GeoJSON batas wilayah:", err);
      }
    }
    loadBoundary();
  }, []);

  // 2. Spatial query UMKM sejenis di dalam buffer (PRD FR-15/FR-16).
  //    Dihitung sinkron dari parameter terbaru -> hasil tidak pernah tertinggal (FR-19, AC-16).
  const localCompetitorMarkers = useMemo(() => {
    if (!candidatePoint || !selectedCategory) return [];
    const result: UmkmItem[] = [];
    for (const umkm of masterUmkm) {
      if (umkm.kategori !== selectedCategory) continue;
      const distMeters = Math.round(
        MapRoutingService.calculateHaversineDistanceKm(
          candidatePoint.lat,
          candidatePoint.lng,
          umkm.latitude,
          umkm.longitude
        ) * 1000
      );
      if (distMeters <= radiusMeters) {
        result.push({ ...umkm, jarak_meter: distMeters });
      }
    }
    result.sort((a, b) => (a.jarak_meter ?? 0) - (b.jarak_meter ?? 0));
    return result;
  }, [candidatePoint, radiusMeters, selectedCategory, masterUmkm]);

  // 3. Proximity terhadap objek terdekat (hanya bergantung pada titik kandidat)
  const nearest = useMemo(() => {
    if (!candidatePoint) return null;
    return {
      jalan: jalanData ? nearestJalan(candidatePoint.lat, candidatePoint.lng, jalanData) : null,
      sekolah: sekolahData ? nearestSekolah(candidatePoint.lat, candidatePoint.lng, sekolahData) : null,
    };
  }, [candidatePoint, jalanData, sekolahData]);

  // 4. Ringkasan hasil analisis lengkap (PRD FR-18 / AC-15)
  const analysisData: AnalysisResultData | null = useMemo(() => {
    if (!candidatePoint || !selectedCategory || !nearest) return null;
    return {
      parameter: {
        latitude: candidatePoint.lat,
        longitude: candidatePoint.lng,
        radius_meter: radiusMeters,
        kategori: selectedCategory,
      },
      umkm_sejenis: {
        jumlah: localCompetitorMarkers.length,
        terdekat: localCompetitorMarkers.slice(0, 5),
        daftar: localCompetitorMarkers,
        koordinat_kelurahan: localCompetitorMarkers.filter((u) => isKoordinatKelurahan(u.source)).length,
      },
      proximity: {
        jalan_terdekat: nearest.jalan,
        sekolah_terdekat: nearest.sekolah,
        sekolah_dalam_radius: sekolahData
          ? countSekolahInRadius(candidatePoint.lat, candidatePoint.lng, radiusMeters, sekolahData)
          : null,
        jalanTersedia: !!jalanData,
        sekolahTersedia: !!sekolahData,
      },
    };
  }, [candidatePoint, selectedCategory, radiusMeters, localCompetitorMarkers, nearest, jalanData, sekolahData]);

  // Masih memuat dataset objek pendukung
  const isAnalyzing = !!candidatePoint && (jalanData === undefined || sekolahData === undefined);

  // 4. Handler Seleksi Kategori (Langkah 1)
  const handleSelectCategory = useCallback(
    (category: string) => {
      setSelectedCategory(category);
      setIsCategoryModalOpen(false);
      setGuardrailWarning(null);
      setSelectedCompetitor(null);
      setCompetitorSidebarState("LIST");

      if (!candidatePoint) {
        setCurrentStep(2);
      }
    },
    [candidatePoint]
  );

  // Utilitas: Point-in-polygon (ray casting) untuk cek apakah klik di dalam Kota Bogor
  const isInsideBogor = useCallback((lat: number, lng: number): boolean => {
    const polygons = bogorPolygonsRef.current;
    if (polygons.length === 0) {
      // Fallback ke bounding box jika GeoJSON belum dimuat
      const b = BOGOR_COORDINATES.bounds;
      return lat >= b.minLat && lat <= b.maxLat && lng >= b.minLng && lng <= b.maxLng;
    }
    for (const ring of polygons) {
      let inside = false;
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const xi = ring[i][0], yi = ring[i][1]; // [lng, lat]
        const xj = ring[j][0], yj = ring[j][1];
        const intersect = ((yi > lat) !== (yj > lat)) &&
          (lng < (xj - xi) * (lat - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
      }
      if (inside) return true;
    }
    return false;
  }, []);

  // 5. Handler Klik Peta (Langkah 2: Tentukan Titik Usaha)
  const handleMapClick = useCallback(
    (coords: { lat: number; lng: number }) => {
      if (!selectedCategory) {
        setGuardrailWarning("Pilih Dulu Kategori UMKM-Mu");
        setIsCategoryModalOpen(true);
        return;
      }

      if (!isInsideBogor(coords.lat, coords.lng)) {
        setGuardrailWarning(
          "Lokasi berada di luar wilayah Kota Bogor. Silakan pilih titik di dalam Kota Bogor."
        );
        return;
      }

      setCandidatePoint(coords);
      setCurrentStep(3);
      setGuardrailWarning(null);
      setIsResultPanelOpen(true);
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setIsLeftPanelOpen(false);
      }
      setSelectedCompetitor(null);
      setCompetitorSidebarState("LIST");

      if (mapRef.current) {
        // Pertahankan level zoom sebelumnya agar tidak tiba-tiba zoom in/out saat pindah titik
        mapRef.current.easeTo({
          center: [coords.lng, coords.lat],
          duration: 450,
        });
      }
    },
    [selectedCategory, isInsideBogor]
  );

  // 5b. Geser marker titik kandidat secara manual (PRD FR-12 metode 2)
  const handleCandidateDragEnd = useCallback(
    (coords: { lat: number; lng: number }): boolean => {
      if (!isInsideBogor(coords.lat, coords.lng)) {
        setGuardrailWarning(
          "Lokasi berada di luar wilayah Kota Bogor. Silakan pilih titik di dalam Kota Bogor."
        );
        return false;
      }
      setGuardrailWarning(null);
      setSelectedCompetitor(null);
      setCompetitorSidebarState("LIST");
      setCandidatePoint(coords);
      return true;
    },
    [isInsideBogor]
  );

  // 6. Handler Perubahan Radius (Langkah 3: Atur Buffer)
  const handleRadiusChange = useCallback(
    (radius: number) => {
      if (!selectedCategory) {
        setGuardrailWarning("Pilih Dulu Kategori UMKM-Mu");
        return;
      }
      if (!candidatePoint) {
        setGuardrailWarning("Pilih Titik Lokasi UMKM-Mu Dulu");
        return;
      }

      // Hasil analisis dihitung ulang otomatis dari radius terbaru (PRD 12.7)
      if (!Number.isFinite(radius) || radius <= 0) return;
      setRadiusMeters(radius);
    },
    [selectedCategory, candidatePoint]
  );

  // 6. Handler Klik Seleksi UMKM Sejenis (dari Pin Peta ATAU dari Papan Hasil Analisis)
  const handleSelectCompetitor = useCallback(
    (comp: UmkmItem) => {
      // Data diambil apa adanya dari dataset final; tidak ada pengisian nilai perkiraan (BR-04).
      const enriched: UmkmItem = comp;

      setSelectedCompetitor(enriched);
      setCompetitorSidebarState("DETAIL");
      setIsLeftPanelOpen(true);
      if (typeof window !== "undefined" && window.innerWidth < 1024) {
        setIsResultPanelOpen(false);
      }

      if (mapRef.current) {
        mapRef.current.easeTo({
          center: [enriched.longitude, enriched.latitude],
          zoom: 15.5,
          duration: 500,
        });
      }
    },
    []
  );

  // Handler Recenter ke Pin UMKM Sejenis
  const handleRecenterCompetitor = useCallback((comp: UmkmItem) => {
    if (mapRef.current) {
      mapRef.current.easeTo({
        center: [comp.longitude, comp.latitude],
        zoom: 15.5,
        duration: 500,
      });
    }
  }, []);

  // 7. Handler Reset / Ubah Parameter
  const handleResetParameters = useCallback(() => {
    setCurrentStep(1);
    setCandidatePoint(null);
    setSelectedCompetitor(null);
    setCompetitorSidebarState("LIST");
    setIsLeftPanelOpen(false);
    setIsResultPanelOpen(false);
    setIsCategoryModalOpen(true);
  }, []);

  // 8. Handler Recenter ke Lokasi Pengguna (Cek Lokasi Saya - Serasi Map Pengunjung)
  const handleRecenterUser = useCallback(() => {
    if (typeof window !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setUserCoords({ lat, lng });
          setHasUserLocation(true);
          if (mapRef.current) {
            mapRef.current.easeTo({ center: [lng, lat], zoom: 15, duration: 500 });
          }
        },
        () => {
          if (mapRef.current) {
            mapRef.current.easeTo({
              center: [userCoords.lng, userCoords.lat],
              zoom: 15,
              duration: 500,
            });
          }
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else if (mapRef.current) {
      mapRef.current.easeTo({
        center: [userCoords.lng, userCoords.lat],
        zoom: 15,
        duration: 500,
      });
    }
  }, [userCoords]);

  // 9. Handler Recenter ke Kota Bogor
  const handleRecenterBogor = useCallback(() => {
    if (mapRef.current) {
      mapRef.current.easeTo({
        center: [BOGOR_COORDINATES.center[1], BOGOR_COORDINATES.center[0]],
        zoom: BOGOR_COORDINATES.defaultZoom,
        duration: 500,
      });
    }
  }, []);

  // UMKM sejenis di dalam radius buffer (langsung dari kalkulasi instan)
  const competitorMarkers: UmkmItem[] = localCompetitorMarkers;

  // Titik UMKM yang dirender di canvas peta:
  // 1. Jika candidatePoint ada: tampilkan UMKM sejenis di dalam buffer (100% cocok dengan radius circle)
  // 2. Jika candidatePoint belum ada tapi selectedCategory ada: tampilkan UMKM sejenis di Bogor
  // 3. Jika belum pilih kategori dan showUmkm aktif: tampilkan master UMKM
  const activeUmkmPins = useMemo(() => {
    if (!showUmkm) return [];
    if (candidatePoint) {
      return localCompetitorMarkers;
    }
    if (selectedCategory) {
      return masterUmkm.filter(
        (u) => u.kategori === selectedCategory
      );
    }
    return masterUmkm;
  }, [showUmkm, candidatePoint, localCompetitorMarkers, selectedCategory, masterUmkm]);

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[var(--color-bg)]">
      {/* MAP MAPLIBRE WEBGL CANVAS */}
      <MapCore
        center={BOGOR_COORDINATES.center}
        zoom={BOGOR_COORDINATES.defaultZoom}
        basemapStyle={basemapStyle}
        showOvertureBuildings={showOvertureBuildings}
        onMapReady={(map) => {
          mapRef.current = map;
        }}
        onMapClick={handleMapClick}
      >
        {/* Layer Batas Wilayah Administrasi & Layer Pendukung (Sekolah & Kampus masuk di dalam buffer saja) */}
        <GeoLayers
          showWilayah={showWilayah}
          showJalan={showJalan}
          showSekolah={showSekolah}
          showPermukiman={showPermukiman}
          bufferCenter={candidatePoint}
          bufferRadiusMeters={radiusMeters}
          onlyShowSekolahInBuffer={true}
        />

        {/* Lingkaran Buffer Analisis (Oranye Putus-putus Sesuai DESIGN.md) */}
        {candidatePoint && (
          <MapCircle
            id="candidate-buffer"
            center={[candidatePoint.lat, candidatePoint.lng]}
            radius={radiusMeters}
            color="#FF8F00"
            weight={2.5}
            dashArray={[3, 3]}
            fillColor="#FF8F00"
            fillOpacity={0.16}
          />
        )}

        {/* Pin Titik Kandidat (dapat digeser untuk meninjau/mengubah posisi) */}
        {candidatePoint && (
          <MapCandidateMarker
            position={[candidatePoint.lat, candidatePoint.lng]}
            draggable={true}
            onDragEnd={handleCandidateDragEnd}
            title="Geser pin atau klik wilayah lain di peta untuk memindahkan titik kandidat"
          />
        )}

        {/* Marker Titik Pengguna (Titik Biru dengan Pulse Halo - Serasi Map Pengunjung) */}
        {hasUserLocation && (
          <MapUserMarker position={[userCoords.lat, userCoords.lng]} />
        )}

        {/* Pin Seluruh Titik UMKM / UMKM Sejenis di atas WebGL GPU Sprite Layer */}
        <PinLayer
          pins={activeUmkmPins}
          variant="competitor"
          categoryOverride={selectedCategory}
          selectedId={selectedCompetitor?.id_umkm}
          onSelectPin={handleSelectCompetitor}
        />
      </MapCore>

      {/* FLOATING UI CONTROLS & WIZARD */}
      <CalonUsahaUI
        currentStep={currentStep}
        selectedCategory={selectedCategory}
        onSelectCategory={handleSelectCategory}
        candidatePoint={candidatePoint}
        radiusMeters={radiusMeters}
        onRadiusChange={handleRadiusChange}
        guardrailWarning={guardrailWarning}
        onDismissWarning={() => setGuardrailWarning(null)}
        isAnalyzing={isAnalyzing}
        analysisData={analysisData}
        isCategoryModalOpen={isCategoryModalOpen}
        onToggleCategoryModal={() => setIsCategoryModalOpen((prev) => !prev)}
        onSetCategoryModalOpen={setIsCategoryModalOpen}
        isResultPanelOpen={isResultPanelOpen}
        onToggleResultPanel={() => {
          setIsResultPanelOpen((prev) => {
            const next = !prev;
            if (next && typeof window !== "undefined" && window.innerWidth < 1024) {
              setIsLeftPanelOpen(false);
            }
            return next;
          });
        }}
        onResetParameters={handleResetParameters}
        onRecenterUser={handleRecenterUser}
        onRecenterBogor={handleRecenterBogor}
        isLeftPanelOpen={isLeftPanelOpen}
        onToggleLeftPanel={() => {
          setIsLeftPanelOpen((prev) => {
            const next = !prev;
            if (next && typeof window !== "undefined" && window.innerWidth < 1024) {
              setIsResultPanelOpen(false);
            }
            return next;
          });
        }}
        competitorSidebarState={competitorSidebarState}
        onSetCompetitorSidebarState={setCompetitorSidebarState}
        selectedCompetitor={selectedCompetitor}
        competitorList={competitorMarkers}
        onSelectCompetitor={handleSelectCompetitor}
        onRecenterCompetitor={handleRecenterCompetitor}
        isLayersOpen={isLayersOpen}
        onToggleLayers={() => setIsLayersOpen((prev) => !prev)}
        showUmkm={showUmkm}
        onToggleShowUmkm={() => setShowUmkm((prev) => !prev)}
        showWilayah={showWilayah}
        onToggleShowWilayah={() => setShowWilayah((prev) => !prev)}
        showJalan={showJalan}
        onToggleShowJalan={() => setShowJalan((prev) => !prev)}
        showSekolah={showSekolah}
        onToggleShowSekolah={() => setShowSekolah((prev) => !prev)}
        showPermukiman={showPermukiman}
        onToggleShowPermukiman={() => setShowPermukiman((prev) => !prev)}
        showOvertureBuildings={showOvertureBuildings}
        onToggleOvertureBuildings={() => setShowOvertureBuildings((prev) => !prev)}
        basemapStyle={basemapStyle}
        onChangeBasemapStyle={setBasemapStyle}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
      />
    </div>
  );
}

export default CalonUsaha;