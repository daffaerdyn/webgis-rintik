"use client";

import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import * as maplibregl from "maplibre-gl";
import MapCore, {
  BOGOR_COORDINATES,
} from "./MapCore";
import GeoLayers from "./GeoLayers";
import PinLayer from "./PinLayer";
import {
  MapCircle,
  MapRouteLayer,
  MapUserMarker,
} from "./Overlays";
import {
  MapRoutingService,
  type RouteResult,
  type TransportMode,
} from "./MapRoutingService";
import PengunjungUI, {
  type UmkmItem,
  type VisitorSidebarState,
} from "./PengunjungUI";
import { GUIDE_STORAGE_KEYS, useMapGuideState } from "./MapGuideModal";
import {
  compareUmkmItems,
  matchesPriceFilter,
  matchesRatingFilter,
  type PriceFilterValue,
  type RatingFilterValue,
  type PriceSortOrder,
  type RatingSortOrder,
} from "@/lib/umkmFilters";
import {
  DAFTAR_KECAMATAN,
  KATEGORI_VALID,
  isRegionMatch,
  normalizeRegionString,
} from "@/lib/constants";
import { loadMasterUmkm } from "@/lib/umkmData";
import type { StatistikPersebaran } from "./PengunjungUI";

const ALL_CATEGORIES = KATEGORI_VALID;

export function Pengunjung() {
  const mapRef = useRef<maplibregl.Map | null>(null);

  // Raw data UMKM dari API atau GeoJSON
  const [allUmkm, setAllUmkm] = useState<UmkmItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Filter state (Multi-select kategori aktif semua secara default, radius 20 Km mencakup seluruh Kota Bogor)
  const [searchKeyword, setSearchKeyword] = useState("");
  const [selectedCategories, setSelectedCategories] = useState<string[]>(ALL_CATEGORIES);
  const [selectedKecamatan, setSelectedKecamatan] = useState<string>("Semua");
  const [selectedKelurahan, setSelectedKelurahan] = useState<string>("Semua");
  const [radiusMeters, setRadiusMeters] = useState<number>(20000);
  const [isRadiusEnabled, setIsRadiusEnabled] = useState<boolean>(true);

  // Filter rentang Harga & Rating (Bisa salah satu atau keduanya)
  const [priceFilter, setPriceFilter] = useState<PriceFilterValue>("all");
  const [ratingFilter, setRatingFilter] = useState<RatingFilterValue>("all");

  // Urutan daftar UMKM di panel kiri (Normal jarak terdekat, atau urut Harga / Rating)
  const [priceSort, setPriceSort] = useState<PriceSortOrder>("none");
  const [ratingSort, setRatingSort] = useState<RatingSortOrder>("none");

  // Koordinat lokasi pengguna / referensi asal
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number }>({
    lat: BOGOR_COORDINATES.center[0],
    lng: BOGOR_COORDINATES.center[1],
  });

  // Toggleable Panels State (Google Maps Style)
  const [isLeftPanelOpen, setIsLeftPanelOpen] = useState(true);
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const [isRadiusOpen, setIsRadiusOpen] = useState(false);
  const [isStatisticsOpen, setIsStatisticsOpen] = useState(false);
  const [isLayersOpen, setIsLayersOpen] = useState(false);
  const {
    isGuideOpen,
    closeGuide: handleCloseGuide,
    toggleGuide: handleToggleGuide,
  } = useMapGuideState(GUIDE_STORAGE_KEYS.pengunjung);

  // Sidebar States (1: LIST, 2: DETAIL, 3: ROUTE, 4: EMPTY)
  const [sidebarState, setSidebarState] = useState<VisitorSidebarState>("LIST");
  const [selectedUmkm, setSelectedUmkm] = useState<UmkmItem | null>(null);

  // Layer Toggles
  const [showUmkm, setShowUmkm] = useState(true);
  const [showWilayah, setShowWilayah] = useState(true);
  const [showJalan, setShowJalan] = useState(false);
  const [showSekolah, setShowSekolah] = useState(true);
  const [showPermukiman, setShowPermukiman] = useState(false);

  // Rute Navigasi State
  const [routeMode, setRouteMode] = useState<TransportMode>("motor");
  const [routeResult, setRouteResult] = useState<RouteResult | null>(null);
  const [isRoutingLoading, setIsRoutingLoading] = useState(false);
  const [isSettingOrigin, setIsSettingOrigin] = useState(false);

  // 1. Ambil Geolocation Browser jika diizinkan (default ke pusat Bogor)
  useEffect(() => {
    if (typeof window !== "undefined" && "geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          // Pastikan berada di sekitar Bogor (radius kasar 20km)
          if (lat >= -6.8 && lat <= -6.4 && lng >= 106.65 && lng <= 106.95) {
            setUserCoords({ lat, lng });
          }
        },
        () => {
          // Gunakan default pusat Bogor jika ditolak
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    }
  }, []);

  // 2. Muat Master UMKM dari dataset final (1.225 record, PRD 10.1a).
  //    Tidak ada nilai default buatan: record tanpa koordinat valid dibuang (FR-03, BR-04).
  //    Jika gagal, tampilkan pesan error yang jujur, bukan daftar kosong (NFR-06, NFR-07).
  useEffect(() => {
    let isMounted = true;
    loadMasterUmkm()
      .then((items) => {
        if (isMounted) setAllUmkm(items);
      })
      .catch((err) => {
        console.error("Gagal memuat dataset UMKM:", err);
        if (isMounted) setLoadError(true);
      })
      .finally(() => {
        if (isMounted) setIsLoading(false);
      });
    return () => {
      isMounted = false;
    };
  }, []);

  // 3. Hitung Jarak dan Filter Data UMKM secara Komprehensif
  const { filteredUmkm, categoryCounts, priceFilterCounts, ratingFilterCounts, statistik } = useMemo(() => {
    // Jumlah per kategori/harga/rating pada filter: mengikuti semua filter aktif KECUALI dimensi dirinya sendiri,
    // sehingga pengguna melihat berapa UMKM yang cocok sebelum memilih opsi.
    const counts: Record<string, number> = Object.fromEntries(ALL_CATEGORIES.map((c) => [c, 0]));
    const priceCounts: Record<PriceFilterValue, number> = {
      all: 0,
      hemat: 0,
      menengah: 0,
      premium: 0,
    };
    const ratingCounts: Record<RatingFilterValue, number> = {
      all: 0,
      below_4_7: 0,
      equal_4_7: 0,
      above_4_7: 0,
    };

    const searchLower = searchKeyword.trim().toLowerCase();
    const isAllKec = selectedKecamatan === "Semua";
    const isAllKel = selectedKelurahan === "Semua";

    const filtered: UmkmItem[] = [];

    allUmkm.forEach((item) => {
      // 1. Filter Kecamatan (Toleran spasi, typo & normalisasi)
      if (!isAllKec) {
        if (!isRegionMatch(item.kecamatan, selectedKecamatan)) {
          return;
        }
      }

      // 2. Filter Kelurahan (Toleran spasi, typo & normalisasi)
      if (!isAllKel) {
        if (!isRegionMatch(item.kelurahan, selectedKelurahan)) {
          return;
        }
      }

      // 3. Filter Kata Kunci Pencarian
      if (searchLower) {
        const matchName = item.nama_umkm.toLowerCase().includes(searchLower);
        const matchDesc = item.deskripsi_produk?.toLowerCase().includes(searchLower) || false;
        const matchAddr = item.alamat?.toLowerCase().includes(searchLower) || false;
        const matchKel = item.kelurahan?.toLowerCase().includes(searchLower) || false;
        const matchKec = item.kecamatan?.toLowerCase().includes(searchLower) || false;

        if (!matchName && !matchDesc && !matchAddr && !matchKel && !matchKec) {
          return;
        }
      }

      // 4. Hitung Jarak Geodesik ke Titik Pengguna
      const distKm = MapRoutingService.calculateHaversineDistanceKm(
        userCoords.lat,
        userCoords.lng,
        item.latitude,
        item.longitude
      );
      const distMeters = Math.round(distKm * 1000);

      // 5. Filter Radius Jangkauan (bila fitur radius sedang aktif)
      if (isRadiusEnabled && distMeters > radiusMeters) {
        return;
      }

      const matchesCategory = selectedCategories.includes(item.kategori);
      const matchesPrice = matchesPriceFilter(item.range_harga, priceFilter);
      const matchesRating = matchesRatingFilter(item.rating, ratingFilter);

      if (matchesPrice && matchesRating && counts[item.kategori] !== undefined) {
        counts[item.kategori]++;
      }

      if (matchesCategory && matchesRating) {
        priceCounts.all++;
        if (matchesPriceFilter(item.range_harga, "hemat")) priceCounts.hemat++;
        else if (matchesPriceFilter(item.range_harga, "menengah")) priceCounts.menengah++;
        else if (matchesPriceFilter(item.range_harga, "premium")) priceCounts.premium++;
      }

      if (matchesCategory && matchesPrice) {
        ratingCounts.all++;
        if (matchesRatingFilter(item.rating, "below_4_7")) ratingCounts.below_4_7++;
        else if (matchesRatingFilter(item.rating, "equal_4_7")) ratingCounts.equal_4_7++;
        else if (matchesRatingFilter(item.rating, "above_4_7")) ratingCounts.above_4_7++;
      }

      if (!matchesCategory || !matchesPrice || !matchesRating) {
        return;
      }

      filtered.push({
        ...item,
        jarak_meter: distMeters,
      });
    });

    // 6. Urutkan berdasarkan Rating/Harga bila aktif, fallback ke jarak terdekat
    filtered.sort((a, b) => compareUmkmItems(a, b, priceSort, ratingSort));

    // Statistik persebaran dihitung dari data hasil filter yang sama dengan peta & daftar
    // (PRD BR-18, BR-19, 12.4).
    const perKategori: Record<string, number> = Object.fromEntries(ALL_CATEGORIES.map((c) => [c, 0]));
    const perKecamatanMap: Record<string, number> = Object.fromEntries(DAFTAR_KECAMATAN.map((k) => [k, 0]));
    for (const item of filtered) {
      if (perKategori[item.kategori] !== undefined) perKategori[item.kategori]++;
      const kec = normalizeRegionString(item.kecamatan);
      if (kec) perKecamatanMap[kec] = (perKecamatanMap[kec] ?? 0) + 1;
    }
    const stats: StatistikPersebaran = {
      total: filtered.length,
      perKategori,
      perKecamatan: Object.entries(perKecamatanMap)
        .map(([nama, jumlah]) => ({ nama, jumlah }))
        .sort((a, b) => b.jumlah - a.jumlah),
    };

    return {
      filteredUmkm: filtered,
      categoryCounts: counts,
      priceFilterCounts: priceCounts,
      ratingFilterCounts: ratingCounts,
      statistik: stats,
    };
  }, [
    allUmkm,
    searchKeyword,
    selectedCategories,
    selectedKecamatan,
    selectedKelurahan,
    radiusMeters,
    isRadiusEnabled,
    userCoords,
    priceFilter,
    ratingFilter,
    priceSort,
    ratingSort,
  ]);

  // Status sidebar efektif: otomatis beralih ke EMPTY jika pencarian tidak menemukan hasil
  const effectiveSidebarState: VisitorSidebarState = useMemo(() => {
    if (sidebarState === "LIST" && !isLoading && filteredUmkm.length === 0 && searchKeyword.trim().length > 0) {
      return "EMPTY";
    }
    return sidebarState;
  }, [sidebarState, isLoading, filteredUmkm.length, searchKeyword]);

  const isLeftPanelOpenRef = useRef(isLeftPanelOpen);
  const isStatisticsOpenRef = useRef(isStatisticsOpen);

  useEffect(() => {
    isLeftPanelOpenRef.current = isLeftPanelOpen;
    isStatisticsOpenRef.current = isStatisticsOpen;
  }, [isLeftPanelOpen, isStatisticsOpen]);

  // Sesuaikan framing rute agar tidak tertutup panel kiri (desktop) atau bottom sheet (mobile)
  const fitRouteBounds = useCallback((coordinates: [number, number][]) => {
    if (!mapRef.current || coordinates.length === 0) return;

    const bounds = new maplibregl.LngLatBounds();
    for (const [lat, lng] of coordinates) {
      bounds.extend([lng, lat]);
    }

    const isMobile = typeof window !== "undefined" && window.innerWidth < 640;
    const viewportW = typeof window !== "undefined" ? window.innerWidth : 1280;
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const padding = isMobile
      ? {
          top: 100,
          bottom: 84,
          left: 40,
          right: 40,
        }
      : {
          top: 72,
          bottom: 52,
          left: isLeftPanelOpenRef.current ? Math.min(340, Math.round(viewportW * 0.36)) : 48,
          right: isStatisticsOpenRef.current ? Math.min(315, Math.round(viewportW * 0.32)) : 48,
        };

    mapRef.current.fitBounds(bounds, {
      padding,
      maxZoom: 16.5,
      duration: reducedMotion ? 0 : 550,
    });
  }, []);

  // Tampilkan kursor crosshair saat mode pilih titik awal rute aktif
  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.getCanvas().style.cursor = isSettingOrigin ? "crosshair" : "";
  }, [isSettingOrigin]);

  // 4. Kalkulasi Rute OSRM Otomatis saat masuk ke State ROUTE atau moda berubah
  useEffect(() => {
    if (sidebarState !== "ROUTE" || !selectedUmkm) {
      return;
    }

    let isMounted = true;
    async function calculateRoute() {
      if (!selectedUmkm) return;
      setIsRoutingLoading(true);
      setRouteResult(null);

      const res = await MapRoutingService.getMultiModalRoute({
        startLat: userCoords.lat,
        startLng: userCoords.lng,
        destLat: selectedUmkm.latitude,
        destLng: selectedUmkm.longitude,
        mode: routeMode,
        idUmkm: selectedUmkm.id_umkm,
      });

      if (isMounted) {
        setRouteResult(res);
        setIsRoutingLoading(false);
        if (res.coordinates.length > 0) {
          fitRouteBounds(res.coordinates);
        }
      }
    }

    calculateRoute();
    return () => {
      isMounted = false;
    };
  }, [sidebarState, selectedUmkm, userCoords, routeMode, fitRouteBounds]);

  const handleFocusRoute = useCallback(() => {
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      isLeftPanelOpenRef.current = false;
      setIsLeftPanelOpen(false);
    }
    if (routeResult && routeResult.coordinates.length > 0) {
      fitRouteBounds(routeResult.coordinates);
    }
  }, [routeResult, fitRouteBounds]);

  const handleToggleSetOrigin = useCallback(() => {
    const next = !isSettingOrigin;
    setIsSettingOrigin(next);
    if (typeof window !== "undefined" && window.innerWidth < 640) {
      const shouldShowSheet = !next;
      isLeftPanelOpenRef.current = shouldShowSheet;
      setIsLeftPanelOpen(shouldShowSheet);
    }
  }, [isSettingOrigin]);

  const handleSetSidebarState = useCallback((nextState: VisitorSidebarState) => {
    if (nextState !== "ROUTE") {
      setIsSettingOrigin(false);
      setRouteResult(null);
    }
    setSidebarState(nextState);
  }, []);

  // Handler Klik pada Peta
  const handleMapClick = useCallback(
    (coords: { lat: number; lng: number }) => {
      if (isSettingOrigin) {
        setUserCoords(coords);
        setIsSettingOrigin(false);
        if (typeof window !== "undefined" && window.innerWidth < 640) {
          isLeftPanelOpenRef.current = true;
          setIsLeftPanelOpen(true);
        }
      }
    },
    [isSettingOrigin]
  );

  // Handler Pilih UMKM
  const handleSelectUmkm = useCallback((umkm: UmkmItem) => {
    setSelectedUmkm(umkm);
    setIsSettingOrigin(false);
    setRouteResult(null);
    setSidebarState("DETAIL");
    isLeftPanelOpenRef.current = true;
    setIsLeftPanelOpen(true);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      isStatisticsOpenRef.current = false;
      setIsStatisticsOpen(false);
    }

    if (mapRef.current) {
      mapRef.current.easeTo({
        center: [umkm.longitude, umkm.latitude],
        zoom: 15.5,
        duration: 500,
      });
    }
  }, []);

  // Handler Recenter ke Pengguna
  const handleRecenterUser = useCallback(() => {
    if (mapRef.current) {
      mapRef.current.easeTo({
        center: [userCoords.lng, userCoords.lat],
        zoom: 14.5,
        duration: 500,
      });
    }
  }, [userCoords]);

  // Handler Zoom In / Zoom Out
  const handleZoomIn = useCallback(() => {
    if (mapRef.current) {
      mapRef.current.zoomIn({ duration: 220 });
    }
  }, []);

  const handleZoomOut = useCallback(() => {
    if (mapRef.current) {
      mapRef.current.zoomOut({ duration: 220 });
    }
  }, []);

  // Handler Toggle Kategori (Multi-select)
  const handleToggleCategory = useCallback((categoryId: string) => {
    setSelectedCategories((prev) => {
      if (prev.includes(categoryId)) {
        return prev.filter((c) => c !== categoryId);
      } else {
        return [...prev, categoryId];
      }
    });
  }, []);

  // Handler Reset Filter
  const handleClearFilters = useCallback(() => {
    setSearchKeyword("");
    setSelectedCategories(ALL_CATEGORIES);
    setSelectedKecamatan("Semua");
    setSelectedKelurahan("Semua");
    setRadiusMeters(20000);
    setIsRadiusEnabled(true);
    setPriceFilter("all");
    setRatingFilter("all");
    setPriceSort("none");
    setRatingSort("none");
    setIsSettingOrigin(false);
    setRouteResult(null);
    setSidebarState("LIST");
  }, []);

  // Handler Pencarian: hasil pencarian langsung ditampilkan sebagai daftar (PRD FR-04),
  // bukan tertahan di detail UMKM yang mungkin sudah tidak cocok dengan kata kunci.
  const handleSearchChange = useCallback((value: string) => {
    setSearchKeyword(value);
    setIsSettingOrigin(false);
    setSidebarState((prev) => (prev === "DETAIL" || prev === "EMPTY" || prev === "ROUTE" ? "LIST" : prev));
    isLeftPanelOpenRef.current = true;
    setIsLeftPanelOpen(true);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      isStatisticsOpenRef.current = false;
      setIsStatisticsOpen(false);
    }
  }, []);

  // Handler Pilih Kecamatan (otomatis reset kelurahan ke "Semua")
  const handleSelectKecamatan = useCallback((kec: string) => {
    setSelectedKecamatan(kec);
    setSelectedKelurahan("Semua");
  }, []);

  const handleCloseFilter = useCallback(() => setIsFilterOpen(false), []);
  const handleCloseRadius = useCallback(() => setIsRadiusOpen(false), []);
  const handleRadiusChange = useCallback((nextRadius: number) => {
    setRadiusMeters(nextRadius);
    setIsRadiusEnabled(true);
  }, []);
  const handleToggleRadiusEnabled = useCallback(() => {
    setIsRadiusEnabled((prev) => !prev);
  }, []);

  // Markers yang dirender pada canvas peta (seluruh titik UMKM tanpa dipotong slice)
  // Pastikan pin tujuan tetap tampil saat mode rute aktif meskipun berada di luar radius baru.
  const renderedMarkers = useMemo(() => {
    if (sidebarState === "ROUTE" && selectedUmkm) {
      if (!showUmkm) return [selectedUmkm];
      const hasSelected = filteredUmkm.some((u) => u.id_umkm === selectedUmkm.id_umkm);
      return hasSelected ? filteredUmkm : [...filteredUmkm, selectedUmkm];
    }
    if (!showUmkm) return [];
    return filteredUmkm;
  }, [filteredUmkm, showUmkm, sidebarState, selectedUmkm]);

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[var(--color-bg)]">
      {/* MAP MAPLIBRE WEBGL CANVAS */}
      <MapCore
        center={BOGOR_COORDINATES.center}
        zoom={BOGOR_COORDINATES.defaultZoom}
        attributionVariant="bottom-center"
        onMapReady={(map) => {
          mapRef.current = map;
        }}
        onMapClick={handleMapClick}
      >
        {/* Layer GeoJSON Pendukung (Sekolah & Kampus masuk di dalam buffer saja) */}
        <GeoLayers
          showWilayah={showWilayah}
          showJalan={showJalan}
          showSekolah={showSekolah}
          showPermukiman={showPermukiman}
          selectedKecamatan={selectedKecamatan}
          selectedKelurahan={selectedKelurahan}
          fitOnSelect={true}
          bufferCenter={userCoords}
          bufferRadiusMeters={isRadiusEnabled ? radiusMeters : null}
          onlyShowSekolahInBuffer={isRadiusEnabled}
        />

        {/* Lingkaran Buffer Jangkauan Pengunjung */}
        {isRadiusEnabled && radiusMeters > 0 && (
          <MapCircle
            id="visitor-radius"
            center={[userCoords.lat, userCoords.lng]}
            radius={radiusMeters}
            color="#2563EB"
            weight={2}
            dashArray={[3, 3]}
            fillColor="#2563EB"
            fillOpacity={radiusMeters >= 20000 ? 0.03 : 0.1}
          />
        )}

        {/* Marker Titik Pengguna (Titik Biru dengan Pulse Halo) */}
        <MapUserMarker position={[userCoords.lat, userCoords.lng]} />

        {/* Marker Titik UMKM (WebGL GPU Sprite Layer + 1 Active DOM Marker) */}
        <PinLayer
          pins={renderedMarkers}
          variant="category"
          selectedId={selectedUmkm?.id_umkm}
          interactive={!isSettingOrigin}
          onSelectPin={handleSelectUmkm}
        />

        {/* Polyline Rute Navigasi (Merah Sekunder #C62828) */}
        {sidebarState === "ROUTE" && routeResult && routeResult.coordinates.length > 0 && (
          <MapRouteLayer
            coordinates={routeResult.coordinates}
            isFallback={routeResult.isFallback}
          />
        )}
      </MapCore>

      {/* FLOATING UI CONTROLS & PANELS */}
      <PengunjungUI
        searchKeyword={searchKeyword}
        onSearchChange={handleSearchChange}
        selectedCategories={selectedCategories}
        onToggleCategory={handleToggleCategory}
        selectedKecamatan={selectedKecamatan}
        onSelectKecamatan={handleSelectKecamatan}
        selectedKelurahan={selectedKelurahan}
        onSelectKelurahan={setSelectedKelurahan}
        radiusMeters={radiusMeters}
        onRadiusChange={handleRadiusChange}
        isRadiusEnabled={isRadiusEnabled}
        onToggleRadiusEnabled={handleToggleRadiusEnabled}
        categoryCounts={categoryCounts}
        onClearFilters={handleClearFilters}
        priceFilter={priceFilter}
        onPriceFilterChange={setPriceFilter}
        ratingFilter={ratingFilter}
        onRatingFilterChange={setRatingFilter}
        priceFilterCounts={priceFilterCounts}
        ratingFilterCounts={ratingFilterCounts}
        priceSort={priceSort}
        onPriceSortChange={setPriceSort}
        ratingSort={ratingSort}
        onRatingSortChange={setRatingSort}
        isLeftPanelOpen={isLeftPanelOpen}
        onToggleLeftPanel={() => {
          setIsLeftPanelOpen((prev) => {
            const next = !prev;
            if (next && typeof window !== "undefined" && window.innerWidth < 1024) {
              setIsStatisticsOpen(false);
            }
            return next;
          });
        }}
        isFilterOpen={isFilterOpen}
        onToggleFilter={() => {
          setIsFilterOpen((prev) => {
            const next = !prev;
            if (next) setIsRadiusOpen(false);
            return next;
          });
        }}
        onCloseFilter={handleCloseFilter}
        isRadiusOpen={isRadiusOpen}
        onToggleRadius={() => {
          setIsRadiusOpen((prev) => {
            const next = !prev;
            if (next) setIsFilterOpen(false);
            return next;
          });
        }}
        onCloseRadius={handleCloseRadius}
        isStatisticsOpen={isStatisticsOpen}
        onToggleStatistics={() => {
          setIsStatisticsOpen((prev) => {
            const next = !prev;
            if (next && typeof window !== "undefined" && window.innerWidth < 1024) {
              setIsLeftPanelOpen(false);
            }
            return next;
          });
        }}
        isLayersOpen={isLayersOpen}
        onToggleLayers={() => setIsLayersOpen((prev) => !prev)}
        isGuideOpen={isGuideOpen}
        onToggleGuide={() => {
          setIsFilterOpen(false);
          setIsRadiusOpen(false);
          handleToggleGuide();
        }}
        onCloseGuide={handleCloseGuide}
        sidebarState={effectiveSidebarState}
        onSetSidebarState={handleSetSidebarState}
        umkmList={filteredUmkm}
        totalFilteredCount={filteredUmkm.length}
        totalDatasetCount={allUmkm.length}
        statistik={statistik}
        isLoading={isLoading}
        loadError={loadError}
        selectedUmkm={selectedUmkm}
        onSelectUmkm={handleSelectUmkm}
        userCoords={userCoords}
        routeResult={routeResult}
        routeMode={routeMode}
        onSelectRouteMode={setRouteMode}
        isRoutingLoading={isRoutingLoading}
        isSettingOrigin={isSettingOrigin}
        onToggleSetOrigin={handleToggleSetOrigin}
        onFocusRoute={handleFocusRoute}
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
        onRecenterUser={handleRecenterUser}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
      />
    </div>
  );
}

export default Pengunjung;
