"use client";

import React, { useState, useMemo, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  Filter,
  Layers,
  MapPin,
  Store,
  Plus,
  Minus,
  X,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  Navigation,
  Crosshair,
  BarChart2,
  Bike,
  Car,
  Footprints,
  RotateCcw,
  Star,
  Wallet,
  ArrowUp,
  ArrowDown,
  ExternalLink,
  LocateFixed,
  Info,
  HelpCircle,
} from "lucide-react";
import {
  buildGoogleMapsDirectionsUrl,
  type TransportMode,
  type RouteResult,
} from "./MapRoutingService";
import LayerPetaDrawer from "./LayerPetaDrawer";
import MapGuideModal from "./MapGuideModal";
import Select, { type SelectOption } from "./Select";
import {
  KATEGORI_RINTIK,
  DAFTAR_KECAMATAN,
  KECAMATAN_KELURAHAN_BOGOR,
  STATISTIK_KECAMATAN_RINTIK,
  TANGGAL_VALIDASI_DATASET,
} from "@/lib/constants";
import {
  PRICE_FILTER_OPTIONS,
  RATING_FILTER_OPTIONS,
  getPriceFilterLabel,
  getRatingFilterLabel,
  parsePriceRange,
  type PriceFilterValue,
  type RatingFilterValue,
  type PriceSortOrder,
  type RatingSortOrder,
} from "@/lib/umkmFilters";
import UmkmDetail, { UmkmRatingHarga } from "./UmkmDetail";
import { isKoordinatKelurahan } from "@/lib/umkmData";
import { useMapBackHref } from "./useMapBackHref";
import { useBottomSheetDrag } from "./useBottomSheetDrag";
import { armLandingReturn } from "@/components/landing/scrollNavigation";

export interface UmkmItem {
  id_umkm: string;
  nama_umkm: string;
  kategori: string;
  deskripsi_produk?: string | null;
  alamat?: string | null;
  kecamatan?: string | null;
  kelurahan?: string | null;
  latitude: number;
  longitude: number;
  range_harga?: string | null;
  rating?: number | null;
  jarak_meter?: number | null;
  /** Sumber data asli dari dataset (PRD BR-20). */
  source?: string | null;
  foto_url?: string;
}

export {
  parsePriceRange,
  type PriceFilterValue,
  type RatingFilterValue,
  type PriceSortOrder,
  type RatingSortOrder,
};

export type VisitorSidebarState = "LIST" | "DETAIL" | "ROUTE" | "EMPTY";

/** Statistik persebaran yang dihitung dari data hasil filter (PRD FR-07, BR-18/19). */
export interface StatistikPersebaran {
  total: number;
  perKategori: Record<string, number>;
  perKecamatan: { nama: string; jumlah: number }[];
}

export interface PengunjungUIProps {
  // Pencarian & Filter
  searchKeyword: string;
  onSearchChange: (value: string) => void;
  selectedCategories: string[];
  onToggleCategory: (cat: string) => void;
  selectedKecamatan: string;
  onSelectKecamatan: (kec: string) => void;
  selectedKelurahan: string;
  onSelectKelurahan: (kel: string) => void;
  radiusMeters: number;
  onRadiusChange: (radius: number) => void;
  isRadiusEnabled: boolean;
  onToggleRadiusEnabled: () => void;
  categoryCounts: Record<string, number>;
  onClearFilters: () => void;

  // Filter Rentang Harga & Rating (Bisa salah satu atau keduanya)
  priceFilter: PriceFilterValue;
  onPriceFilterChange: (value: PriceFilterValue) => void;
  ratingFilter: RatingFilterValue;
  onRatingFilterChange: (value: RatingFilterValue) => void;
  priceFilterCounts: Record<PriceFilterValue, number>;
  ratingFilterCounts: Record<RatingFilterValue, number>;

  // Pengurutan Daftar UMKM di Sidebar (Normal jarak / Harga / Rating)
  priceSort: PriceSortOrder;
  onPriceSortChange: (order: PriceSortOrder) => void;
  ratingSort: RatingSortOrder;
  onRatingSortChange: (order: RatingSortOrder) => void;

  // Toggleable Panels State (Google Maps Style)
  isLeftPanelOpen: boolean;
  onToggleLeftPanel: () => void;
  isFilterOpen: boolean;
  onToggleFilter: () => void;
  onCloseFilter: () => void;
  isRadiusOpen: boolean;
  onToggleRadius: () => void;
  onCloseRadius: () => void;
  isStatisticsOpen: boolean;
  onToggleStatistics: () => void;
  isLayersOpen: boolean;
  onToggleLayers: () => void;
  isGuideOpen: boolean;
  onToggleGuide: () => void;
  onCloseGuide: () => void;

  // Sidebar States (1: LIST, 2: DETAIL, 3: ROUTE, 4: EMPTY)
  sidebarState: VisitorSidebarState;
  onSetSidebarState: (state: VisitorSidebarState) => void;

  // Data UMKM & Seleksi
  umkmList: UmkmItem[];
  totalFilteredCount: number;
  /** jumlah seluruh record dataset yang berhasil dimuat */
  totalDatasetCount: number;
  statistik: StatistikPersebaran;
  isLoading: boolean;
  loadError: boolean;
  selectedUmkm: UmkmItem | null;
  onSelectUmkm: (umkm: UmkmItem) => void;

  // Rute Navigasi
  userCoords?: { lat: number; lng: number };
  routeResult: RouteResult | null;
  routeMode: TransportMode;
  onSelectRouteMode: (mode: TransportMode) => void;
  isRoutingLoading: boolean;
  isSettingOrigin: boolean;
  onToggleSetOrigin: () => void;
  onFocusRoute?: () => void;

  // Layers Control
  showUmkm: boolean;
  onToggleShowUmkm: () => void;
  showWilayah: boolean;
  onToggleShowWilayah: () => void;
  showJalan: boolean;
  onToggleShowJalan: () => void;
  showSekolah: boolean;
  onToggleShowSekolah: () => void;
  showPermukiman: boolean;
  onToggleShowPermukiman: () => void;

  // Recenter & Zoom Actions
  onRecenterUser: () => void;
  onZoomIn?: () => void;
  onZoomOut?: () => void;
}


export function PengunjungUI({
  searchKeyword,
  onSearchChange,
  selectedCategories,
  onToggleCategory,
  selectedKecamatan,
  onSelectKecamatan,
  selectedKelurahan,
  onSelectKelurahan,
  radiusMeters,
  onRadiusChange,
  isRadiusEnabled,
  onToggleRadiusEnabled,
  categoryCounts,
  onClearFilters,
  priceFilter,
  onPriceFilterChange,
  ratingFilter,
  onRatingFilterChange,
  priceFilterCounts,
  ratingFilterCounts,
  priceSort,
  onPriceSortChange,
  ratingSort,
  onRatingSortChange,
  isLeftPanelOpen,
  onToggleLeftPanel,
  isFilterOpen,
  onToggleFilter,
  onCloseFilter,
  isRadiusOpen,
  onToggleRadius,
  onCloseRadius,
  isStatisticsOpen,
  onToggleStatistics,
  isLayersOpen,
  onToggleLayers,
  isGuideOpen,
  onToggleGuide,
  onCloseGuide,
  sidebarState,
  onSetSidebarState,
  umkmList,
  totalFilteredCount,
  totalDatasetCount,
  statistik,
  isLoading,
  loadError,
  selectedUmkm,
  onSelectUmkm,
  userCoords,
  routeResult,
  routeMode,
  onSelectRouteMode,
  isRoutingLoading,
  isSettingOrigin,
  onToggleSetOrigin,
  onFocusRoute,
  showUmkm,
  onToggleShowUmkm,
  showWilayah,
  onToggleShowWilayah,
  showJalan,
  onToggleShowJalan,
  showSekolah,
  onToggleShowSekolah,
  showPermukiman,
  onToggleShowPermukiman,
  onRecenterUser,
  onZoomIn,
  onZoomOut,
}: PengunjungUIProps) {
  const backHref = useMapBackHref();
  const filterButtonRef = useRef<HTMLButtonElement | null>(null);
  const filterModalRef = useRef<HTMLDivElement | null>(null);
  const radiusButtonRef = useRef<HTMLButtonElement | null>(null);
  const radiusModalRef = useRef<HTMLDivElement | null>(null);

  const {
    setPanelEl: setLeftPanelEl,
    setScrollEl: setLeftScrollEl,
    handlePointerDown: handleLeftPointerDown,
    shouldSuppressClick: shouldSuppressLeftClick,
  } = useBottomSheetDrag({
    isOpen: isLeftPanelOpen,
    onClose: onToggleLeftPanel,
  });

  const {
    setPanelEl: setStatsPanelEl,
    setScrollEl: setStatsScrollEl,
    handlePointerDown: handleStatsPointerDown,
    shouldSuppressClick: shouldSuppressStatsClick,
  } = useBottomSheetDrag({
    isOpen: isStatisticsOpen,
    onClose: onToggleStatistics,
  });

  useEffect(() => {
    if (!isFilterOpen && !isRadiusOpen) return;

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target) return;

      const insideSelectMenu = Boolean(target.closest?.('[data-rintik-select-menu="true"]'));

      if (isFilterOpen) {
        const insideFilterButton = Boolean(filterButtonRef.current?.contains(target));
        const insideFilterModal = Boolean(filterModalRef.current?.contains(target));
        const onFilterBackdrop = Boolean(target.closest?.('[data-rintik-backdrop="filter"]'));
        if (!insideFilterButton && !insideFilterModal && !insideSelectMenu && !onFilterBackdrop) {
          onCloseFilter();
        }
      }

      if (isRadiusOpen) {
        const insideRadiusButton = Boolean(radiusButtonRef.current?.contains(target));
        const insideRadiusModal = Boolean(radiusModalRef.current?.contains(target));
        const onRadiusBackdrop = Boolean(target.closest?.('[data-rintik-backdrop="radius"]'));
        if (!insideRadiusButton && !insideRadiusModal && !onRadiusBackdrop) {
          onCloseRadius();
        }
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (document.querySelector('[data-rintik-select-menu="true"]')) return;
      if (isFilterOpen) onCloseFilter();
      if (isRadiusOpen) onCloseRadius();
    };

    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isFilterOpen, isRadiusOpen, onCloseFilter, onCloseRadius]);

  const kelurahanOptions = useMemo(
    () =>
      selectedKecamatan && selectedKecamatan !== "Semua"
        ? KECAMATAN_KELURAHAN_BOGOR[selectedKecamatan] || []
        : [],
    [selectedKecamatan]
  );

  // Hitung jumlah filter aktif (Kategori non-default, Kecamatan, Kelurahan, Harga, Rating)
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategories.length < 5) count += 1;
    if (selectedKecamatan !== "Semua") count += 1;
    if (selectedKelurahan !== "Semua") count += 1;
    if (priceFilter !== "all") count += 1;
    if (ratingFilter !== "all") count += 1;
    return count;
  }, [selectedCategories, selectedKecamatan, selectedKelurahan, priceFilter, ratingFilter]);

  const hasActiveFilter = activeFilterCount > 0;

  const kecamatanSelectOptions = useMemo<SelectOption<string>[]>(
    () => [
      {
        value: "Semua",
        triggerLabel: "Kecamatan: Semua",
        label: "Semua Kecamatan",
        rightMeta: "Kota Bogor",
      },
      ...DAFTAR_KECAMATAN.map((kec) => ({
        value: kec,
        triggerLabel: kec,
        label: kec,
        rightMeta: `${(KECAMATAN_KELURAHAN_BOGOR[kec] || []).length} kelurahan`,
      })),
    ],
    []
  );

  const kelurahanSelectOptions = useMemo<SelectOption<string>[]>(
    () => [
      {
        value: "Semua",
        triggerLabel: selectedKecamatan === "Semua" ? "Pilih Kec. dulu" : "Kelurahan: Semua",
        label: "Semua Kelurahan",
        rightMeta: selectedKecamatan === "Semua" ? undefined : selectedKecamatan,
      },
      ...kelurahanOptions.map((kel) => ({
        value: kel,
        triggerLabel: kel,
        label: kel,
      })),
    ],
    [selectedKecamatan, kelurahanOptions]
  );

  const pricePopoverOptions = useMemo<SelectOption<PriceFilterValue>[]>(
    () =>
      PRICE_FILTER_OPTIONS.map((opt) => ({
        value: opt.value,
        triggerLabel: opt.triggerLabel,
        label: opt.label,
        inlineMeta: opt.badge,
        description: opt.description,
        count: priceFilterCounts[opt.value],
        icon: <Wallet className="w-3.5 h-3.5" />,
      })),
    [priceFilterCounts]
  );

  const ratingPopoverOptions = useMemo<SelectOption<RatingFilterValue>[]>(
    () =>
      RATING_FILTER_OPTIONS.map((opt) => ({
        value: opt.value,
        triggerLabel: opt.triggerLabel,
        label: opt.label,
        inlineMeta: opt.badge,
        description: opt.description,
        count: ratingFilterCounts[opt.value],
        icon: <Star className="w-3.5 h-3.5" />,
      })),
    [ratingFilterCounts]
  );

  const listSubtitle = useMemo(() => {
    let sortText = "Diurutkan terdekat dari titik referensi Anda";
    if (ratingSort !== "none" && priceSort !== "none") {
      const ratingDir = ratingSort === "desc" ? "terbesar ke kecil" : "kecil ke besar";
      const priceDir = priceSort === "asc" ? "terendah ke tinggi" : "tertinggi ke rendah";
      sortText = `Diurutkan rating ${ratingDir} dan harga ${priceDir}`;
    } else if (ratingSort !== "none") {
      sortText =
        ratingSort === "desc"
          ? "Diurutkan rating dari terbesar ke kecil"
          : "Diurutkan rating dari kecil ke besar";
    } else if (priceSort !== "none") {
      sortText =
        priceSort === "asc"
          ? "Diurutkan harga dari terendah ke tertinggi"
          : "Diurutkan harga dari tertinggi ke terendah";
    }

    const activeFilters: string[] = [];
    if (priceFilter !== "all") activeFilters.push(`Harga ${getPriceFilterLabel(priceFilter)}`);
    if (ratingFilter !== "all") activeFilters.push(`Rating ${getRatingFilterLabel(ratingFilter)}`);

    if (activeFilters.length === 0) return sortText;
    return `${sortText} (filter ${activeFilters.join(" dan ")})`;
  }, [priceSort, ratingSort, priceFilter, ratingFilter]);

  // Batasi jumlah kartu yang dirender di DOM awal (50 item) + infinite scroll otomatis agar ringan
  const [visibleCount, setVisibleCount] = useState<number>(50);

  // Reset jumlah kartu saat daftar hasil berubah. Dilakukan saat render (pola "adjusting state
  // when a prop changes" dari React), bukan di useEffect, agar tidak memicu render berantai.
  const [prevUmkmList, setPrevUmkmList] = useState(umkmList);
  if (prevUmkmList !== umkmList) {
    setPrevUmkmList(umkmList);
    setVisibleCount(50);
  }

  const visibleUmkmList = useMemo(() => {
    return umkmList.slice(0, visibleCount);
  }, [umkmList, visibleCount]);

  const handleListScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
      if (visibleCount < umkmList.length) {
        setVisibleCount((prev) => Math.min(prev + 50, umkmList.length));
      }
    }
  };

  return (
    <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden font-[var(--font-sans)]">
      {/* BANNER MODE GANTI TITIK AWAL RUTE */}
      {isSettingOrigin && (
        <div className="absolute top-24 lg:top-14 left-1/2 -translate-x-1/2 pointer-events-auto z-40 max-w-[calc(100vw-24px)]">
          <div
            role="status"
            className="bg-[var(--brand-red)] text-[var(--ink-on-dark)] px-3.5 py-1.5 rounded-full shadow-lg flex items-center gap-2 text-xs font-bold animate-in fade-in slide-in-from-top-2 duration-150 motion-reduce:animate-none"
          >
            <Crosshair className="w-3.5 h-3.5 shrink-0" />
            <span>Klik titik mana saja di peta untuk menentukan titik awal rute</span>
            <button
              type="button"
              onClick={onToggleSetOrigin}
              className="px-2 py-0.5 rounded-full bg-[var(--bg-surface-white)] text-[var(--brand-red)] text-[11px] font-bold hover:bg-[var(--color-bg)] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] shrink-0"
            >
              Batal
            </button>
          </div>
        </div>
      )}

      {/* 1. TOP-LEFT CONTROLS: STANDALONE BACK/MAP BUTTON + SEARCH PILL + FILTER BUTTON + RADIUS BUTTON */}
      <div className={`absolute top-2.5 sm:top-3 left-2.5 sm:left-3 right-2.5 sm:right-auto pointer-events-none flex flex-col lg:flex-row lg:items-center gap-1.5 max-w-[calc(100vw-20px)] sm:max-w-[calc(100vw-24px)] ${
        (isFilterOpen || isRadiusOpen) ? "z-50" : "z-30"
      }`}>
        {/* ROW 1: Standalone Back Button + Search Bar Pill + (Mobile-only Statistik Button) */}
        <div className="flex items-center gap-1.5 w-full sm:w-auto pointer-events-auto">
          {/* A. STANDALONE BUTTON KEMBALI / MAP */}
          <Link
            href={backHref}
            scroll={false}
            onClick={armLandingReturn}
            title="Kembali ke halaman sebelumnya"
            className="flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 md:w-9 md:h-9 rounded-full bg-[var(--bg-surface-white)] shadow-md border border-[var(--border-subtle)] hover:bg-[var(--color-bg)] active:scale-[0.98] text-[var(--ink-primary)] transition-colors shrink-0 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <ChevronLeft className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </Link>

          {/* B. SEARCH INPUT PILL */}
          <div className="flex-1 sm:flex-initial flex items-center bg-[var(--bg-surface-white)] rounded-full px-3 py-1 sm:py-1.5 shadow-md border border-[var(--border-subtle)] sm:w-[215px] md:w-[235px] lg:w-[245px] gap-1.5 min-w-0">
            <input
              type="text"
              value={searchKeyword}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari UMKM, kelurahan, ke..."
              className="w-full text-xs sm:text-[13px] bg-transparent outline-none focus:outline-none focus-visible:outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] truncate"
            />
            {searchKeyword && (
              <button
                type="button"
                onClick={() => onSearchChange("")}
                className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] p-0.5 rounded-full focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] shrink-0"
                title="Hapus kata kunci"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
          </div>

          {/* MOBILE-ONLY PANDUAN (?) & STATISTIK BUTTONS */}
          <button
            type="button"
            onClick={onToggleGuide}
            aria-label="Panduan Penggunaan"
            aria-expanded={isGuideOpen}
            className={`sm:hidden flex items-center justify-center w-9 h-9 rounded-full shadow-md border transition-colors shrink-0 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${
              isGuideOpen
                ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)]"
                : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
            }`}
            title="Panduan Penggunaan & Legenda"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onToggleStatistics}
            className={`sm:hidden flex items-center justify-center w-9 h-9 rounded-full shadow-md border transition-colors shrink-0 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
              isStatisticsOpen
                ? "bg-[var(--brand-red)] text-white border-[var(--brand-red)]"
                : "bg-[var(--bg-surface-white)] text-[var(--brand-red)] border-[var(--border-subtle)]"
            }`}
            title="Statistik Persebaran"
            aria-label="Statistik Persebaran"
          >
            <BarChart2 className="w-4 h-4" />
          </button>
        </div>

        {/* ROW 2: Filter Button + Radius Button */}
        <div className="flex items-center gap-1.5 py-0.5 sm:py-0 pointer-events-auto">
          {/* C. FILTER BUTTON & FLOATING POPOVER */}
          <div className="relative shrink-0">
            <button
              ref={filterButtonRef}
              type="button"
              onClick={onToggleFilter}
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs font-semibold shadow-md border transition-colors whitespace-nowrap shrink-0 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${hasActiveFilter
                ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)]"
                : isFilterOpen
                  ? "bg-[var(--bg-surface-white)] text-[var(--brand-orange)] border-[var(--brand-orange)] ring-2 ring-[var(--brand-orange)]/20"
                  : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
                }`}
              title="Buka Filter Kategori, Wilayah, Harga, dan Rating"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filter</span>
              {hasActiveFilter && (
                <span className="w-4 h-4 rounded-full bg-[var(--bg-surface-white)] text-[var(--brand-orange)] text-[10px] font-black flex items-center justify-center shadow-xs">
                  {activeFilterCount}
                </span>
              )}
              {isFilterOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-current" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              )}
            </button>

            {/* Backdrop Mobile untuk Filter */}
            {isFilterOpen && (
              <div
                data-rintik-backdrop="filter"
                className="fixed inset-0 bg-black/40 z-40 sm:hidden pointer-events-auto"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseFilter();
                }}
              />
            )}

            {/* FLOATING FILTER POPOVER CARD */}
            {isFilterOpen && (
              <div
                ref={filterModalRef}
                className={`fixed sm:absolute inset-x-3 sm:inset-x-auto bottom-3 sm:bottom-auto sm:top-full sm:mt-1.5 bg-[var(--bg-surface-white)] rounded-2xl p-3.5 sm:p-4 shadow-lg border border-[var(--border-subtle)] sm:w-[372px] md:w-[408px] max-h-[80vh] sm:max-h-[82vh] overflow-y-auto rintik-scroll z-50 animate-dropdown-in flex flex-col gap-3 pointer-events-auto ${isLeftPanelOpen ? "sm:left-0 lg:left-0" : "sm:left-0"
                  }`}
              >
                {/* Header with Title + Live Result + Reset */}
                <div className="flex items-center justify-between pb-2.5 border-b border-[var(--border-subtle)]">
                  <div className="flex items-center gap-2">
                    <Filter className="w-3.5 h-3.5 text-[var(--brand-orange)] shrink-0" />
                    <div>
                      <h3 className="text-[13px] font-bold text-[var(--ink-primary)]">Filter UMKM</h3>
                      <p className="text-[11px] text-[var(--ink-muted)]">Kategori, wilayah, harga & rating</p>
                    </div>
                  </div>
                  {hasActiveFilter && (
                    <button
                      type="button"
                      onClick={onClearFilters}
                      className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold text-[var(--brand-red)] hover:bg-[var(--color-bg)] border border-[var(--brand-red)]/30 transition-colors cursor-pointer"
                      title="Reset Semua Filter"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>Reset</span>
                    </button>
                  )}
                </div>

                {/* Section 1: Kategori Usaha (Multi-select) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11.5px] font-bold text-[var(--ink-secondary)]">
                      Kategori usaha
                    </span>
                    <span className="text-[10.5px] text-[var(--ink-muted)]">
                      {selectedCategories.length} dari 5 aktif
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.values(KATEGORI_RINTIK).map((cat) => {
                      const isEnabled = selectedCategories.includes(cat.id);
                      const count = categoryCounts[cat.id] || 0;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => onToggleCategory(cat.id)}
                          style={{
                            backgroundColor: isEnabled ? cat.warna : "var(--color-bg)",
                            color: isEnabled ? "var(--color-white)" : "var(--ink-primary)",
                            borderColor: isEnabled ? cat.warna : "var(--border-subtle)",
                          }}
                          className={`flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border transition-opacity cursor-pointer active:scale-95 ${isEnabled ? "shadow-xs font-bold" : "opacity-75 hover:opacity-100"
                            }`}
                        >
                          <span
                            className="w-1.5 h-1.5 rounded-full shrink-0"
                            style={{
                              backgroundColor: isEnabled ? "var(--color-white)" : cat.warna,
                            }}
                          />
                          <span>{cat.nama}</span>
                          <span
                            className={`text-[10.5px] ${isEnabled ? "text-white/90" : "text-[var(--ink-muted)]"
                              }`}
                          >
                            ({count.toLocaleString("id-ID")})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Section 2: Wilayah Administrasi (Modern Dropdown Kecamatan & Kelurahan) */}
                <div className="flex flex-col gap-1.5">
                  <span className="text-[11.5px] font-bold text-[var(--ink-secondary)]">
                    Wilayah administrasi
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <Select
                      value={selectedKecamatan}
                      onChange={onSelectKecamatan}
                      options={kecamatanSelectOptions}
                      leadingIcon={<MapPin className="w-3.5 h-3.5" />}
                      menuTitle="Pilih Kecamatan"
                      ariaLabel="Filter Kecamatan"
                      isActive={selectedKecamatan !== "Semua"}
                      divideFirstOption={true}
                      minMenuWidth={250}
                    />

                    <Select
                      value={selectedKelurahan}
                      onChange={onSelectKelurahan}
                      options={kelurahanSelectOptions}
                      leadingIcon={<MapPin className="w-3.5 h-3.5" />}
                      menuTitle={
                        selectedKecamatan === "Semua"
                          ? "Pilih Kecamatan dulu"
                          : `Kelurahan di ${selectedKecamatan}`
                      }
                      ariaLabel="Filter Kelurahan"
                      disabled={selectedKecamatan === "Semua"}
                      isActive={selectedKelurahan !== "Semua"}
                      divideFirstOption={true}
                      minMenuWidth={250}
                    />
                  </div>
                </div>

                {/* Section 3: Rentang Harga & Rating (Modern Dropdown, bisa salah satu atau keduanya) */}
                <div className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-bold text-[var(--ink-secondary)]">
                      Rentang harga & rating
                    </span>
                    <span className="text-[10.5px] text-[var(--ink-muted)] font-medium">
                      Bisa pilih salah satu / keduanya
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <Select
                      value={priceFilter}
                      onChange={onPriceFilterChange}
                      options={pricePopoverOptions}
                      leadingIcon={<Wallet className="w-3.5 h-3.5" />}
                      menuTitle="Pilih Rentang Harga"
                      menuFooterNote="Pengelompokan berdasarkan batas atas harga UMKM."
                      ariaLabel="Filter Rentang Harga"
                      isActive={priceFilter !== "all"}
                      divideFirstOption={true}
                      minMenuWidth={315}
                    />

                    <Select
                      value={ratingFilter}
                      onChange={onRatingFilterChange}
                      options={ratingPopoverOptions}
                      leadingIcon={<Star className="w-3.5 h-3.5" />}
                      menuTitle="Pilih Tingkat Rating"
                      ariaLabel="Filter Tingkat Rating"
                      isActive={ratingFilter !== "all"}
                      divideFirstOption={true}
                      minMenuWidth={248}
                    />
                  </div>
                </div>

                {/* Footer: Live Count + Tutup Button */}
                <div className="pt-2.5 border-t border-[var(--border-subtle)] flex items-center justify-between">
                  <span className="text-[11.5px] font-medium text-[var(--ink-secondary)]">
                    Hasil: <strong className="text-[var(--brand-red)] font-bold">{totalFilteredCount.toLocaleString("id-ID")}</strong> UMKM
                  </span>
                  <button
                    type="button"
                    onClick={onToggleFilter}
                    className="px-3.5 py-1 rounded-full bg-[var(--brand-orange)] hover:bg-[var(--brand-orange-hover)] text-[var(--ink-on-dark)] text-[11.5px] font-bold shadow-md transition-colors cursor-pointer active:scale-95"
                  >
                    Tutup Filter
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* D. BUTTON RADIUS: TEPAT DI SEBELAH KANAN BUTTON FILTER */}
          <div className="relative shrink-0">
            <button
              ref={radiusButtonRef}
              type="button"
              onClick={onToggleRadius}
              aria-label={
                isRadiusEnabled
                  ? `Pengaturan radius (${radiusMeters >= 1000 ? `${(radiusMeters / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} KM` : `${radiusMeters} m`})`
                  : "Pengaturan radius (Nonaktif)"
              }
              className={`flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs font-semibold shadow-md border transition-colors whitespace-nowrap active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${isRadiusOpen
                ? "bg-[var(--bg-surface-white)] text-[var(--brand-orange)] border-[var(--brand-orange)] ring-2 ring-[var(--brand-orange)]/20"
                : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
                }`}
            >
              <span>Radius:</span>
              {isRadiusEnabled ? (
                <span className="font-bold text-[var(--brand-red)]">
                  {radiusMeters <= 0
                    ? "0 KM"
                    : radiusMeters >= 1000
                      ? `${(radiusMeters / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} KM`
                      : `${radiusMeters} m`}
                </span>
              ) : (
                <span className="font-semibold text-[var(--ink-muted)]">
                  Nonaktif
                </span>
              )}
              {isRadiusOpen ? (
                <ChevronUp className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
              )}
            </button>

            {/* Backdrop Mobile untuk Radius */}
            {isRadiusOpen && (
              <div
                data-rintik-backdrop="radius"
                className="fixed inset-0 bg-black/40 z-40 sm:hidden pointer-events-auto"
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseRadius();
                }}
              />
            )}

            {/* RADIUS POPUP / EXPANDED SELECTOR: 0 - 20 KM CUSTOM */}
            {isRadiusOpen && (
              <div
                ref={radiusModalRef}
                className="fixed sm:absolute inset-x-3 sm:inset-x-auto bottom-3 sm:bottom-auto sm:top-full sm:left-0 sm:mt-1.5 bg-[var(--bg-surface-white)] rounded-2xl p-3.5 shadow-lg border border-[var(--border-subtle)] sm:w-[265px] md:w-[280px] max-h-[80vh] overflow-y-auto rintik-scroll pointer-events-auto flex flex-col gap-2.5 z-50 animate-dropdown-in"
              >
                {/* Header with live status badge and ON/OFF switch */}
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-[var(--ink-primary)]">
                      Radius Jangkauan
                    </div>
                    <div className="text-[11px] text-[var(--ink-muted)]">
                      {isRadiusEnabled
                        ? "Jarak custom 0 sampai 20 KM"
                        : "Filter & lingkaran radius nonaktif"}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isRadiusEnabled ? (
                      <span className="text-[11px] font-extrabold text-[var(--brand-red)] bg-red-50 border border-red-200 px-2 py-0.5 rounded-full shadow-xs">
                        {radiusMeters <= 0
                          ? "0 KM"
                          : radiusMeters >= 1000
                            ? `${(radiusMeters / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} KM`
                            : `${radiusMeters} m`}
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold text-[var(--ink-muted)] bg-[var(--color-bg)] border border-[var(--border-subtle)] px-2 py-0.5 rounded-full">
                        Nonaktif
                      </span>
                    )}
                    <button
                      type="button"
                      role="switch"
                      aria-checked={isRadiusEnabled}
                      aria-label={isRadiusEnabled ? "Nonaktifkan filter radius" : "Aktifkan filter radius"}
                      title={isRadiusEnabled ? "Matikan filter radius" : "Aktifkan filter radius"}
                      onClick={onToggleRadiusEnabled}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${isRadiusEnabled
                        ? "bg-[var(--brand-orange)]"
                        : "bg-[var(--ink-muted)]/35"
                        }`}
                    >
                      <span
                        aria-hidden="true"
                        className={`pointer-events-none block h-4 w-4 rounded-full bg-[var(--bg-surface-white)] shadow-xs transition-transform ${isRadiusEnabled ? "translate-x-4" : "translate-x-0"}`}
                      />
                    </button>
                  </div>
                </div>

                <div className={`flex flex-col gap-2.5 transition-opacity ${isRadiusEnabled ? "opacity-100" : "opacity-55"}`}>
                  {/* Continuous Range Slider */}
                  <div className="flex flex-col gap-1">
                    <input
                      type="range"
                      min="0"
                      max="20000"
                      step="100"
                      value={radiusMeters}
                      onChange={(e) => onRadiusChange(Number(e.target.value))}
                      aria-label="Atur jarak radius dalam meter"
                      className={`w-full cursor-pointer h-2 bg-slate-200 rounded-lg appearance-none ${isRadiusEnabled ? "accent-[var(--brand-orange)]" : "accent-[var(--ink-muted)]"}`}
                    />
                    <div className="flex justify-between text-[10.5px] text-[var(--ink-muted)] font-medium px-0.5">
                      <span>0</span>
                      <span>5 KM</span>
                      <span>10 KM</span>
                      <span>15 KM</span>
                      <span>20 KM</span>
                    </div>
                  </div>

                  {/* Stepper Buttons for Quick Single Kilometer Adjustments */}
                  <div className="flex items-center justify-between px-2.5 py-1 bg-[var(--color-bg)] rounded-xl border border-[var(--border-subtle)] text-xs">
                    <span className="text-[11px] font-medium text-[var(--ink-secondary)]">
                      Sesuaikan per 1 KM:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => onRadiusChange(Math.max(0, radiusMeters - 1000))}
                        className="w-6 h-6 rounded-lg bg-[var(--bg-surface-white)] hover:bg-[var(--border-cream)] active:scale-[0.98] text-[var(--ink-primary)] font-bold flex items-center justify-center transition-colors border border-[var(--border-subtle)] shadow-xs focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] text-xs cursor-pointer"
                        title="Kurangi 1 KM"
                      >
                        -
                      </button>
                      <span className="min-w-[42px] text-center font-bold text-[var(--ink-primary)] text-xs tabular-nums">
                        {radiusMeters >= 1000 ? `${(radiusMeters / 1000).toFixed(0)} KM` : `${radiusMeters}m`}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRadiusChange(Math.min(20000, radiusMeters + 1000))}
                        className="w-6 h-6 rounded-lg bg-[var(--bg-surface-white)] hover:bg-[var(--border-cream)] active:scale-[0.98] text-[var(--ink-primary)] font-bold flex items-center justify-center transition-colors border border-[var(--border-subtle)] shadow-xs focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] text-xs cursor-pointer"
                        title="Tambah 1 KM"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Milestone Quick Jump Buttons */}
                  <div className="flex flex-col gap-1 pt-1 border-t border-[var(--border-subtle)]">
                    <span className="text-[11px] font-semibold text-[var(--ink-muted)]">
                      Preset Cepat
                    </span>
                    <div className="grid grid-cols-5 gap-1">
                      {[
                        { label: "250m", value: 250 },
                        { label: "500m", value: 500 },
                        { label: "1 KM", value: 1000 },
                        { label: "2 KM", value: 2000 },
                        { label: "3 KM", value: 3000 },
                        { label: "4 KM", value: 4000 },
                        { label: "5 KM", value: 5000 },
                        { label: "10 KM", value: 10000 },
                        { label: "15 KM", value: 15000 },
                        { label: "20 KM", value: 20000 },
                      ].map((item) => (
                        <button
                          key={item.value}
                          type="button"
                          onClick={() => onRadiusChange(item.value)}
                          className={`py-1 text-[11px] font-semibold rounded-lg border transition-colors whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${isRadiusEnabled && radiusMeters === item.value
                            ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)] shadow-xs"
                            : "bg-[var(--color-bg)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:bg-[var(--border-cream)]"
                            }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. RIGHT FLOATING BUTTONS: PANDUAN (?) + STATISTIK PERSEBARAN (Desktop & Tablet only, mobile uses row 1 buttons) */}
      <div className="hidden sm:flex absolute top-3 right-3 pointer-events-auto items-center gap-2 z-20">
        <button
          type="button"
          onClick={onToggleGuide}
          aria-label="Panduan Penggunaan"
          aria-expanded={isGuideOpen}
          title="Panduan Penggunaan & Legenda"
          className={`w-8 h-8 rounded-full shadow-lg border flex items-center justify-center transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer active:scale-[0.98] ${
            isGuideOpen
              ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)]"
              : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
          }`}
        >
          <HelpCircle className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleStatistics}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold shadow-lg border transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] whitespace-nowrap cursor-pointer ${isStatisticsOpen
            ? "bg-[var(--brand-red)] text-[var(--ink-on-dark)] border-[var(--brand-red)]"
            : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
            }`}
        >
          <BarChart2
            className={`w-3.5 h-3.5 ${isStatisticsOpen ? "text-[var(--ink-on-dark)]" : "text-[var(--brand-red)]"
              }`}
          />
          <span>Statistik</span>
        </button>
      </div>

      {/* 4. LEFT FLOATING PANEL (4 DISTINCT STATES) */}
      {isLeftPanelOpen && (
        <div
          ref={setLeftPanelEl}
          className="absolute left-0 sm:left-3 right-0 sm:right-auto bottom-0 sm:bottom-3.5 top-[88px] sm:top-[84px] lg:top-[52px] w-full max-w-full sm:max-w-[280px] md:max-w-[290px] lg:max-w-[300px] xl:max-w-[310px] bg-[var(--bg-surface-white)] rounded-t-[20px] sm:rounded-2xl shadow-lg sm:shadow-2xl border-t sm:border border-[var(--border-subtle)] flex flex-col pointer-events-auto overflow-hidden [contain:layout_style] rintik-sheet-transition z-25"
        >
          {/* Mobile Bottom-Sheet Drag Handle */}
          <div
            onPointerDown={handleLeftPointerDown}
            className={`sm:hidden flex items-center justify-center pt-2 pb-1 cursor-grab active:cursor-grabbing select-none touch-none shrink-0 ${
              sidebarState === "EMPTY" ? "bg-[var(--bg-surface-white)]" : "bg-[var(--color-bg)]"
            }`}
            title="Geser ke bawah untuk menutup"
          >
            <span
              aria-hidden="true"
              className="block w-10 h-1 rounded-full bg-[var(--ink-muted)] opacity-40"
            />
          </div>

          {/* STATE 1: DAFTAR UMKM */}
          {sidebarState === "LIST" && (
            <div className="flex flex-col flex-1 min-h-0">
              {/* Header Panel */}
              <div
                onPointerDown={handleLeftPointerDown}
                className="px-3 pt-1.5 pb-2.5 sm:p-3 bg-[var(--color-bg)] border-b border-[var(--border-cream)] flex items-start justify-between gap-2 touch-none sm:touch-auto shrink-0"
              >
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--ink-primary)] leading-snug">
                    {totalFilteredCount.toLocaleString("id-ID")} UMKM di Kota Bogor
                  </h2>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5 leading-snug">
                    {listSubtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleLeftPanel}
                  className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--border-cream)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] shrink-0 cursor-pointer"
                  title="Tutup Panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Quick Sort Toolbar: Harga (none / naik / turun) & Rating (normal jarak / terbesar / terkecil) */}
              <div
                onPointerDown={handleLeftPointerDown}
                className="px-3 py-1.5 bg-[var(--color-bg)] border-b border-[var(--border-cream)] flex items-center justify-between gap-1.5 flex-wrap touch-none sm:touch-auto shrink-0"
              >
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10.5px] font-bold text-[var(--ink-muted)]">
                    Urutkan:
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      if (priceSort === "none") onPriceSortChange("asc");
                      else if (priceSort === "asc") onPriceSortChange("desc");
                      else onPriceSortChange("none");
                    }}
                    title={
                      priceSort === "none"
                        ? "Urutkan harga terendah ke tertinggi"
                        : priceSort === "asc"
                          ? "Harga terendah ke tertinggi, klik untuk tertinggi ke terendah"
                          : "Harga tertinggi ke terendah, klik untuk kembali ke jarak terdekat"
                    }
                    aria-label={
                      priceSort === "none"
                        ? "Urutkan harga: normal"
                        : priceSort === "asc"
                          ? "Urutkan harga: terendah ke tertinggi"
                          : "Urutkan harga: tertinggi ke terendah"
                    }
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                      priceSort !== "none"
                        ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)] font-bold shadow-xs hover:bg-[var(--brand-orange-hover)]"
                        : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] font-semibold hover:border-[var(--brand-orange)]"
                    }`}
                  >
                    <Wallet
                      className={`w-3 h-3 shrink-0 ${
                        priceSort !== "none" ? "text-[var(--ink-on-dark)]" : "text-[var(--ink-muted)]"
                      }`}
                    />
                    <span>Harga</span>
                    {priceSort === "asc" && <ArrowUp className="w-3 h-3 shrink-0" />}
                    {priceSort === "desc" && <ArrowDown className="w-3 h-3 shrink-0" />}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (ratingSort === "none") onRatingSortChange("desc");
                      else if (ratingSort === "desc") onRatingSortChange("asc");
                      else onRatingSortChange("none");
                    }}
                    title={
                      ratingSort === "none"
                        ? "Urutkan rating dari terbesar ke kecil"
                        : ratingSort === "desc"
                          ? "Rating terbesar ke kecil, klik untuk kecil ke besar"
                          : "Rating kecil ke besar, klik untuk kembali ke jarak terdekat"
                    }
                    aria-label={
                      ratingSort === "none"
                        ? "Urutkan rating: normal jarak terdekat"
                        : ratingSort === "desc"
                          ? "Urutkan rating: terbesar ke kecil"
                          : "Urutkan rating: kecil ke besar"
                    }
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] border transition-colors cursor-pointer active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                      ratingSort !== "none"
                        ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)] font-bold shadow-xs hover:bg-[var(--brand-orange-hover)]"
                        : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] font-semibold hover:border-[var(--brand-orange)]"
                    }`}
                  >
                    <Star
                      className={`w-3 h-3 shrink-0 ${
                        ratingSort !== "none" ? "text-[var(--ink-on-dark)]" : "text-[var(--ink-muted)]"
                      }`}
                    />
                    <span>Rating</span>
                    {ratingSort === "desc" && <ArrowDown className="w-3 h-3 shrink-0" />}
                    {ratingSort === "asc" && <ArrowUp className="w-3 h-3 shrink-0" />}
                  </button>
                </div>

                {(priceSort !== "none" || ratingSort !== "none") && (
                  <button
                    type="button"
                    onClick={() => {
                      onPriceSortChange("none");
                      onRatingSortChange("none");
                    }}
                    className="text-[10.5px] font-bold text-[var(--brand-red)] hover:underline cursor-pointer"
                  >
                    Reset Urutan
                  </button>
                )}
              </div>

              {/* Scrollable UMKM Card List */}
              <div
                ref={setLeftScrollEl}
                onScroll={handleListScroll}
                className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y rintik-scroll p-2.5 space-y-2"
              >
                {isLoading ? (
                  <div className="p-5 text-center text-[var(--ink-muted)] text-xs motion-safe:animate-pulse">
                    Memuat data UMKM…
                  </div>
                ) : loadError ? (
                  <div className="p-5 text-center text-[var(--brand-red)] text-xs">
                    Data UMKM gagal dimuat. Periksa koneksi lalu muat ulang halaman.
                  </div>
                ) : umkmList.length === 0 ? (
                  <div className="p-5 text-center text-[var(--ink-muted)] text-xs">
                    Tidak ada UMKM yang ditemukan dalam radius atau filter ini.
                  </div>
                ) : (
                  visibleUmkmList.map((item) => {
                    const catToken = KATEGORI_RINTIK[item.kategori] || {
                      warna: "var(--brand-orange)",
                      nama: item.kategori,
                    };

                    return (
                      <div
                        key={item.id_umkm}
                        onClick={() => {
                          if (shouldSuppressLeftClick()) return;
                          onSelectUmkm(item);
                        }}
                        className="rintik-list-card group flex flex-col gap-1 p-2.5 bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)] rounded-xl border border-[var(--border-subtle)] hover:border-[var(--brand-orange)] transition-colors cursor-pointer shadow-sm active:scale-[0.99]"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-[13px] font-bold text-[var(--ink-primary)] truncate group-hover:text-[var(--brand-red)] leading-snug">
                            {item.nama_umkm}
                          </h3>
                          <span
                            style={{
                              backgroundColor: catToken.warna,
                              color: "var(--color-white)",
                            }}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                          >
                            {catToken.nama}
                          </span>
                        </div>

                        <p className="text-[11.5px] text-[var(--ink-muted)] line-clamp-1">
                          {item.deskripsi_produk || "Deskripsi tidak tersedia"}
                        </p>

                        {/* Indikator Rating & Range Harga */}
                        <div className="flex items-center gap-1.5 text-[11px] font-medium pt-0.5">
                          <span className="flex items-center gap-1 font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200 shrink-0">
                            <Star className="w-2.5 h-2.5 fill-amber-500 text-amber-500" />
                            <span>{item.rating != null ? item.rating.toFixed(1) : "–"}</span>
                          </span>
                          <span className="text-[var(--ink-muted)]">·</span>
                          <span className="font-semibold text-[var(--ink-primary)] truncate">
                            {item.range_harga || "Harga tidak tersedia"}
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-[11.5px] pt-1 border-t border-[var(--border-subtle)]">
                          <span className="flex items-center gap-1 text-[var(--ink-secondary)] truncate">
                            <MapPin className="w-3 h-3 text-[var(--brand-red)] shrink-0" />
                            <span className="truncate">
                              {item.kelurahan || item.kecamatan || "Wilayah tidak tersedia"}
                            </span>
                          </span>

                          {item.jarak_meter != null && (
                            <span className="text-[var(--brand-red)] font-bold text-[11.5px] shrink-0 tabular-nums">
                              ± {item.jarak_meter >= 1000 ? `${(item.jarak_meter / 1000).toFixed(1)} KM` : `${item.jarak_meter} m`}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Panel Footer Count */}
              <div className="p-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:pb-2 bg-[var(--color-bg)] border-t border-[var(--border-cream)] text-center text-[11px] text-[var(--ink-muted)] font-medium shrink-0">
                Menampilkan {Math.min(umkmList.length, visibleCount).toLocaleString("id-ID")} dari {totalFilteredCount.toLocaleString("id-ID")} hasil ({totalDatasetCount.toLocaleString("id-ID")} UMKM) · Data {TANGGAL_VALIDASI_DATASET}
              </div>
            </div>
          )}

          {/* STATE 2: DETAIL UMKM (Map Pengunjung-3) */}
          {sidebarState === "DETAIL" && selectedUmkm && (
            <div className="flex flex-col flex-1 min-h-0">
              {/* Back Link */}
              <div
                onPointerDown={handleLeftPointerDown}
                className="px-2.5 pt-1.5 pb-2 sm:p-2.5 bg-[var(--color-bg)] border-b border-[var(--border-cream)] flex items-center justify-between touch-none sm:touch-auto shrink-0"
              >
                <button
                  type="button"
                  onClick={() => onSetSidebarState("LIST")}
                  className="flex items-center gap-1 text-xs font-bold text-[var(--brand-red)] hover:underline focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Hasil pencarian</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleLeftPanel}
                  className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Detail Content */}
              <div
                ref={setLeftScrollEl}
                className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y rintik-scroll p-3 space-y-3"
              >
                {/* Title & Category Badge */}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-[15px] font-extrabold text-[var(--ink-primary)] leading-snug">
                      {selectedUmkm.nama_umkm}
                    </h2>
                    <span
                      style={{
                        backgroundColor:
                          KATEGORI_RINTIK[selectedUmkm.kategori]?.warna || "var(--brand-orange)",
                        color: "var(--color-white)",
                      }}
                      className="text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0"
                    >
                      {selectedUmkm.kategori}
                    </span>
                  </div>
                  <UmkmRatingHarga umkm={selectedUmkm} />
                  {selectedUmkm.jarak_meter != null && (
                    <p className="text-[11.5px] text-[var(--ink-muted)] mt-1">
                      Jarak dari titik referensi: ±{" "}
                      {selectedUmkm.jarak_meter >= 1000
                        ? `${(selectedUmkm.jarak_meter / 1000).toFixed(1)} km`
                        : `${selectedUmkm.jarak_meter} m`}
                    </p>
                  )}
                </div>

                <UmkmDetail umkm={selectedUmkm} />
              </div>

              {/* Action Buttons */}
              <div className="p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-2.5 bg-[var(--color-bg)] border-t border-[var(--border-cream)] flex gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSetSidebarState("ROUTE")}
                  title="Tampilkan pratinjau rute di peta RINTIK terlebih dahulu"
                  className="flex-1 min-w-0 py-2 rounded-xl bg-[var(--brand-orange)] hover:bg-[var(--brand-orange-hover)] text-[var(--ink-on-dark)] text-xs font-bold transition-colors flex items-center justify-center gap-1.5 text-center leading-tight cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Navigation className="w-3.5 h-3.5 shrink-0" />
                  <span>Rute ke sini</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onRadiusChange(1000);
                    onSetSidebarState("LIST");
                  }}
                  className="px-3 py-2 rounded-xl bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)] border border-[var(--border-subtle)] text-[var(--ink-primary)] text-xs font-semibold transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] shrink-0"
                >
                  UMKM terdekat
                </button>
              </div>
            </div>
          )}

          {/* STATE 3: PANDUAN RUTE DI PETA RINTIK + OPSIONAL BUKA GOOGLE MAPS */}
          {sidebarState === "ROUTE" && selectedUmkm && (() => {
            const isKelurahanCoord = isKoordinatKelurahan(selectedUmkm.source);
            const googleMapsUrl = buildGoogleMapsDirectionsUrl({
              origin: userCoords,
              destLat: selectedUmkm.latitude,
              destLng: selectedUmkm.longitude,
              mode: routeMode,
              namaUmkm: selectedUmkm.nama_umkm,
              alamat: selectedUmkm.alamat,
              kelurahan: selectedUmkm.kelurahan,
              kecamatan: selectedUmkm.kecamatan,
              useAddressQuery: isKelurahanCoord,
            });
            return (
            <div className="flex flex-col flex-1 min-h-0">
              {/* Back Link */}
              <div
                onPointerDown={handleLeftPointerDown}
                className="px-2.5 pt-1.5 pb-2 sm:p-2.5 bg-[var(--color-bg)] border-b border-[var(--border-cream)] flex items-center justify-between touch-none sm:touch-auto shrink-0"
              >
                <button
                  type="button"
                  onClick={() => onSetSidebarState("DETAIL")}
                  className="flex items-center gap-1 text-xs font-bold text-[var(--brand-red)] hover:underline cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Detail UMKM</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleLeftPanel}
                  className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  title="Tutup Panel Rute"
                  aria-label="Tutup Panel Rute"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Route Parameters */}
              <div
                ref={setLeftScrollEl}
                className="p-3 pb-4 flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y rintik-scroll space-y-2.5"
              >
                <div>
                  <h2 className="text-sm font-bold text-[var(--ink-primary)] leading-snug">
                    Rute ke {selectedUmkm.nama_umkm}
                  </h2>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Jalur ditampilkan langsung pada peta RINTIK sebelum beralih ke navigasi eksternal.
                  </p>
                </div>

                {/* Origin & Destination Card */}
                <div className="p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--border-cream)] space-y-1.5 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[var(--map-user-blue)] shrink-0" />
                    <span className="text-[var(--ink-secondary)]">
                      Titik awal: <strong>Lokasi Anda (titik biru)</strong>
                    </span>
                  </div>
                  <div className="h-3 border-l-2 border-dashed border-[var(--border-cream)] ml-1" />
                  <div className="flex items-center gap-2">
                    <span className="w-2 h-2 rounded-full bg-[var(--brand-red)] shrink-0" />
                    <span className="text-[var(--ink-secondary)] truncate">
                      Tujuan: <strong>{selectedUmkm.nama_umkm}</strong>
                      {selectedUmkm.kelurahan ? `, ${selectedUmkm.kelurahan}` : ""}
                    </span>
                  </div>
                </div>

                {/* Transport Mode Tabs */}
                <div>
                  <span className="text-[11px] font-bold text-[var(--ink-muted)] block mb-1">
                    Moda Transportasi
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { id: "motor" as TransportMode, label: "Motor", icon: Bike, speed: "30 km/jam" },
                      { id: "mobil" as TransportMode, label: "Mobil", icon: Car, speed: "22 km/jam" },
                      { id: "jalan_kaki" as TransportMode, label: "Jalan kaki", icon: Footprints, speed: "4.8 km/jam" },
                    ].map((mode) => {
                      const Icon = mode.icon;
                      const isActive = routeMode === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          onClick={() => onSelectRouteMode(mode.id)}
                          className={`flex flex-col items-center justify-center py-2 px-1 rounded-xl border transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${isActive
                            ? "bg-[var(--color-primary)] text-[var(--ink-primary)] border-[var(--brand-orange)] font-bold shadow-sm"
                            : "bg-[var(--bg-surface-white)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
                            }`}
                        >
                          <Icon className="w-3.5 h-3.5 mb-0.5" />
                          <span className="text-xs font-semibold">{mode.label}</span>
                          <span className="text-[10px] opacity-80">{mode.speed}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Route Result Estimate Card */}
                {isRoutingLoading ? (
                  <div className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-primary)] text-center text-xs text-[var(--ink-primary)] motion-safe:animate-pulse">
                    Menghitung rute di peta RINTIK…
                  </div>
                ) : routeResult ? (
                  <div className="p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--brand-red)] space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-base sm:text-lg font-extrabold text-[var(--brand-red)] leading-tight tabular-nums">
                          ± {routeResult.distanceKm} KM ({routeResult.durationMinutes} mnt)
                        </div>
                        <div className="text-[11px] text-[var(--ink-secondary)] mt-0.5">
                          {routeResult.isFallback
                            ? "Estimasi garis lurus di peta RINTIK (layanan rute eksternal sedang sibuk)."
                            : "Rute jalan ditampilkan di peta RINTIK via layanan OSRM."}
                        </div>
                      </div>
                      {onFocusRoute && (
                        <button
                          type="button"
                          onClick={onFocusRoute}
                          title="Pusatkan jalur rute di peta RINTIK"
                          className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface-white)] hover:bg-[var(--border-cream)] border border-[var(--border-subtle)] text-[11px] font-semibold text-[var(--ink-primary)] transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                          <LocateFixed className="w-3 h-3 text-[var(--brand-red)]" />
                          <span>Fokus</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : null}

                {isKelurahanCoord && (
                  <div className="p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-primary)] text-[var(--ink-primary)] text-[11px] leading-snug flex gap-2">
                    <Info className="w-3.5 h-3.5 text-[var(--brand-orange)] shrink-0 mt-0.5" />
                    <span>
                      Pin UMKM ini masih berada di tingkat kelurahan, bukan titik presisi gerai. Jalur di peta RINTIK bersifat perkiraan; tombol Google Maps diarahkan langsung ke nama dan alamat gerai.
                    </span>
                  </div>
                )}
              </div>

              {/* Action Buttons: Rute di Peta RINTIK dulu, baru tombol buka Google Maps */}
              <div className="p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-2.5 bg-[var(--color-bg)] border-t border-[var(--border-cream)] flex gap-2 shrink-0 relative z-10">
                <button
                  type="button"
                  onClick={onToggleSetOrigin}
                  className={`min-w-0 py-2 px-2.5 rounded-xl text-xs font-semibold border transition-colors flex items-center justify-center gap-1 text-center leading-tight cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                    !isRoutingLoading && routeResult ? "flex-1" : "w-full"
                  } ${isSettingOrigin
                    ? "bg-[var(--brand-red)] text-[var(--ink-on-dark)] border-[var(--brand-red)]"
                    : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
                    }`}
                >
                  <Crosshair className="w-3.5 h-3.5 shrink-0" />
                  <span>{isSettingOrigin ? "Klik peta untuk titik" : "Ganti titik awal"}</span>
                </button>
                {!isRoutingLoading && routeResult && (
                  <a
                    href={googleMapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={
                      isKelurahanCoord
                        ? "Buka Google Maps mencari nama dan alamat gerai ini"
                        : "Buka navigasi ke koordinat gerai di Google Maps"
                    }
                    className="flex-1 min-w-0 py-2 px-2.5 rounded-xl bg-[var(--brand-orange)] hover:bg-[var(--brand-orange-hover)] text-[var(--ink-on-dark)] text-xs font-bold transition-colors flex items-center justify-center gap-1 text-center leading-tight cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                    <span>Buka Google Maps</span>
                  </a>
                )}
              </div>
            </div>
            );
          })()}

          {/* STATE 4: HASIL KOSONG (Map Pengunjung-5) */}
          {sidebarState === "EMPTY" && (
            <div
              onPointerDown={handleLeftPointerDown}
              className="flex flex-col flex-1 min-h-0 justify-between p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4 text-center touch-none sm:touch-auto"
            >
              <div className="my-auto space-y-2.5">
                <div className="w-10 h-10 rounded-full bg-[var(--color-bg)] text-[var(--brand-red)] flex items-center justify-center mx-auto border border-[var(--brand-red)]">
                  <Search className="w-5 h-5" />
                </div>
                <h3 className="text-sm font-bold text-[var(--brand-red)]">
                  Tidak ada UMKM yang sesuai
                </h3>
                <p className="text-xs text-[var(--ink-muted)]">
                  Coba kata kunci lain, atau hapus filter yang aktif.
                </p>
              </div>

              <button
                type="button"
                onClick={onClearFilters}
                className="w-full py-2 rounded-xl bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--ink-primary)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              >
                Hapus pencarian
              </button>
            </div>
          )}
        </div>
      )}

      {/* 5. RIGHT DRAWER: STATISTIK PERSEBARAN (Map Pengunjung-2) - LAYER PALING ATAS (z-50) */}
      {isStatisticsOpen && (
        <div
          ref={setStatsPanelEl}
          className="absolute top-auto bottom-0 left-0 right-0 max-h-[calc(100dvh-88px)] sm:top-[52px] sm:bottom-auto sm:left-auto sm:right-3 sm:max-h-[calc(100dvh-68px)] w-full max-w-full sm:max-w-[265px] md:max-w-[275px] xl:max-w-[285px] bg-[var(--bg-surface-white)] rounded-t-[20px] sm:rounded-2xl shadow-lg sm:shadow-2xl border-t sm:border border-[var(--border-subtle)] flex flex-col pointer-events-auto overflow-hidden [contain:layout_style] rintik-sheet-transition z-50"
        >
          {/* Mobile Bottom-Sheet Drag Handle */}
          <div
            onPointerDown={handleStatsPointerDown}
            className="sm:hidden flex items-center justify-center pt-2 pb-1 bg-[var(--color-bg)] cursor-grab active:cursor-grabbing select-none touch-none shrink-0"
            title="Geser ke bawah untuk menutup"
          >
            <span
              aria-hidden="true"
              className="block w-10 h-1 rounded-full bg-[var(--ink-muted)] opacity-40"
            />
          </div>

          {/* Header */}
          <div
            onPointerDown={handleStatsPointerDown}
            className="px-3.5 pt-1.5 pb-2.5 sm:py-2.5 bg-[var(--color-bg)] border-b border-[var(--border-cream)] flex items-center justify-between touch-none sm:touch-auto shrink-0"
          >
            <div className="flex items-center gap-1.5 text-xs sm:text-[13px] font-bold text-[var(--ink-primary)]">
              <BarChart2 className="w-3.5 h-3.5 text-[var(--brand-red)]" />
              <span>Statistik persebaran</span>
            </div>
            <button
              type="button"
              onClick={onToggleStatistics}
              className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--border-cream)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              title="Tutup Statistik"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Content */}
          <div
            ref={setStatsScrollEl}
            className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y rintik-scroll p-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-3 space-y-2.5 text-xs"
          >
            {/* Total Count Display */}
            <div>
              <div className="text-[1.75rem] leading-none font-black text-[var(--brand-red)] tabular-nums">
                {statistik.total.toLocaleString("id-ID")}
              </div>
              <div className="text-[11px] font-semibold text-[var(--ink-muted)] mt-1 leading-snug">
                UMKM sesuai filter aktif · dari {totalDatasetCount.toLocaleString("id-ID")} UMKM{" "}
                {selectedKelurahan !== "Semua"
                  ? `· Kel. ${selectedKelurahan}`
                  : selectedKecamatan !== "Semua"
                  ? `· Kec. ${selectedKecamatan}`
                  : "· Kota Bogor"}
              </div>
            </div>

            {/* Breakdown Per Kategori */}
            <div>
              <span className="font-bold text-[11px] text-[var(--ink-muted)] block mb-1.5">
                Per Kategori
              </span>
              <div className="space-y-1.5">
                {Object.values(KATEGORI_RINTIK).map((cat) => {
                  const count = statistik.perKategori[cat.id] || 0;
                  const pct = statistik.total > 0 ? (count / statistik.total) * 100 : 0;
                  return (
                    <div key={cat.id}>
                      <div className="flex justify-between text-[11.5px] mb-0.5">
                        <span className="font-medium text-[var(--ink-secondary)]">
                          {cat.nama}
                        </span>
                        <span className="font-bold text-[var(--ink-primary)] tabular-nums">
                          {count.toLocaleString("id-ID")} ({pct.toFixed(0)}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[var(--color-bg)] overflow-hidden">
                        <div
                          style={{
                            width: `${pct}%`,
                            backgroundColor: cat.warna,
                          }}
                          className="h-full rounded-full transition-opacity duration-300"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Breakdown Per Kecamatan (Semua Kategori Ground Truth) */}
            <div>
              <span className="font-bold text-[11px] text-[var(--ink-muted)] block mb-1.5">
                Per Kecamatan (sesuai filter)
              </span>
              <div className="space-y-1.5">
                {statistik.perKecamatan.map((dist) => {
                  const isCurrentSelected = selectedKecamatan === dist.nama;
                  const persentase = statistik.total > 0 ? Math.round((dist.jumlah / statistik.total) * 100) : 0;
                  const warna =
                    STATISTIK_KECAMATAN_RINTIK.find((k) => k.nama === dist.nama)?.warna || "var(--brand-red)";
                  return (
                    <div
                      key={dist.nama}
                      onClick={() => {
                        if (shouldSuppressStatsClick()) return;
                        onSelectKecamatan(isCurrentSelected ? "Semua" : dist.nama);
                      }}
                      className="cursor-pointer group"
                    >
                      <div className="flex justify-between text-[11.5px] mb-0.5">
                        <span
                          className={`font-medium ${isCurrentSelected
                            ? "text-[var(--brand-red)] font-bold"
                            : "text-[var(--ink-secondary)] group-hover:text-[var(--ink-primary)]"
                            }`}
                        >
                          {dist.nama}
                        </span>
                        <span className="font-bold text-[var(--ink-primary)] tabular-nums">
                          {dist.jumlah.toLocaleString("id-ID")} ({persentase}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[var(--color-bg)] overflow-hidden">
                        <div
                          style={{
                            width: `${persentase}%`,
                            backgroundColor: isCurrentSelected ? "var(--brand-red)" : warna,
                          }}
                          className="h-full rounded-full transition-opacity duration-300"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. BOTTOM-RIGHT CONTROLS: LAYER DRAWER & RECENTER */}
      <div
        className={`absolute bottom-6 pointer-events-auto flex flex-col items-end gap-2 z-20 ${
          isStatisticsOpen
            ? "right-3 sm:right-[288px] md:right-[298px] xl:right-[308px]"
            : "right-3"
        }`}
      >
        {/* Layer Peta & Legenda Drawer (Map Pengunjung-6) */}
        {isLayersOpen && (
          <LayerPetaDrawer
            variant="pengunjung"
            totalUmkmCount={totalDatasetCount}
            onClose={onToggleLayers}
            showUmkm={showUmkm}
            onToggleShowUmkm={onToggleShowUmkm}
            showWilayah={showWilayah}
            onToggleShowWilayah={onToggleShowWilayah}
            showSekolah={showSekolah}
            onToggleShowSekolah={onToggleShowSekolah}
            showJalan={showJalan}
            onToggleShowJalan={onToggleShowJalan}
            showPermukiman={showPermukiman}
            onToggleShowPermukiman={onToggleShowPermukiman}
          />
        )}

        {/* Controls Container: Layer (atas) + Row [Lokasi Saya (kiri) | Zoom +/- (kanan)] */}
        <div className="flex flex-col items-end gap-1.5">
          {/* Button Layer: tepat di atas button +/- */}
          <button
            type="button"
            onClick={onToggleLayers}
            className={`w-9 h-9 rounded-full shadow-lg border flex items-center justify-center transition-colors active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${isLayersOpen
              ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)]"
              : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
              }`}
            title="Layer & Legenda Peta"
            aria-label="Layer dan Legenda Peta"
            aria-expanded={isLayersOpen}
          >
            <Layers className="w-4 h-4" />
          </button>

          {/* Bottom Row: Button Lokasi Saya di sebelah kiri Button Zoom +/- */}
          <div className="flex items-center gap-1.5">
            {/* Button Lokasi Saya */}
            <button
              type="button"
              onClick={onRecenterUser}
              className="w-9 h-9 rounded-full bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)] active:scale-[0.98] text-[var(--ink-primary)] shadow-lg border border-[var(--border-subtle)] flex items-center justify-center transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              title="Pusatkan ke Lokasi Saya"
            >
              <Crosshair className="w-4 h-4 text-blue-600" />
            </button>

            {/* Button +/- Zoom In/Out */}
            <div className="flex flex-col w-9 bg-[var(--bg-surface-white)] rounded-xl shadow-lg border border-[var(--border-subtle)] overflow-hidden">
              <button
                type="button"
                onClick={onZoomIn}
                className="w-9 h-8 flex items-center justify-center hover:bg-[var(--color-bg)] active:scale-[0.95] text-[var(--ink-primary)] transition-colors border-b border-[var(--border-subtle)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                title="Perbesar Peta (Zoom In)"
              >
                <Plus className="w-3.5 h-3.5 text-[var(--ink-primary)]" />
              </button>
              <button
                type="button"
                onClick={onZoomOut}
                className="w-9 h-8 flex items-center justify-center hover:bg-[var(--color-bg)] active:scale-[0.95] text-[var(--ink-primary)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                title="Perkecil Peta (Zoom Out)"
              >
                <Minus className="w-3.5 h-3.5 text-[var(--ink-primary)]" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* 7. BOTTOM-LEFT TOGGLE BUTTON FOR LEFT PANEL (Google Maps Style) */}
      <div
        className={`absolute bottom-6 left-3 pointer-events-auto z-20 ${
          isFilterOpen || isRadiusOpen ? "hidden sm:block" : "block"
        }`}
      >
        <button
          type="button"
          onClick={onToggleLeftPanel}
          aria-label={isLeftPanelOpen ? "Sembunyikan Daftar UMKM" : "Tampilkan Daftar UMKM"}
          className="w-12 h-12 rounded-full bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)] active:scale-[0.98] text-[var(--ink-primary)] shadow-lg border border-[var(--border-subtle)] flex items-center justify-center transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
          title={isLeftPanelOpen ? "Sembunyikan Panel" : "Tampilkan Daftar UMKM"}
        >
          {isLeftPanelOpen ? (
            <X className="w-5 h-5 text-[var(--brand-red)]" />
          ) : (
            <Store className="w-5 h-5 text-[var(--brand-red)]" />
          )}
        </button>
      </div>
      {/* 8. MODAL PANDUAN RINGKAS (?) */}
      <MapGuideModal
        isOpen={isGuideOpen}
        variant="pengunjung"
        onClose={onCloseGuide}
        onOpenLayers={() => {
          if (!isLayersOpen) onToggleLayers();
        }}
      />
    </div>
  );
}

export default PengunjungUI;
