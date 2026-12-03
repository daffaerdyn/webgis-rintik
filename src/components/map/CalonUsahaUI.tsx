"use client";

import React, { useState, useMemo, useEffect } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  X,
  MapPin,
  AlertCircle,
  Sliders,
  Info,
  RotateCcw,
  Store,
  Compass,
  Search,
  Layers,
  Plus,
  Minus,
  Crosshair,
  BarChart2,
  MousePointerClick,
  HelpCircle,
} from "lucide-react";
import { KATEGORI_RINTIK, TOTAL_UMKM_VALID, TANGGAL_VALIDASI_DATASET } from "@/lib/constants";
import { formatJarak, type ProximityResult } from "@/lib/proximity";
import UmkmDetail, { UmkmRatingHarga } from "./UmkmDetail";
import type { UmkmItem } from "./PengunjungUI";
import LayerPetaDrawer, { MiniSchoolIcon } from "./LayerPetaDrawer";
import MapGuideModal from "./MapGuideModal";
import LocationSearchControl from "./LocationSearchControl";
import Select, { type SelectOption } from "./Select";
import type { LocationSearchEntry } from "@/lib/locationSearch";
import { useMapBackHref } from "./useMapBackHref";
import { armLandingReturn } from "@/components/landing/scrollNavigation";

export type AnalysisCompetitor = UmkmItem;

/**
 * Hasil analisis lokasi (PRD FR-18 / AC-15). Selalu dihitung ulang secara sinkron dari parameter
 * terbaru (titik + kategori + radius), sehingga tidak pernah menampilkan hasil lama (FR-19 / AC-16).
 */
export interface AnalysisResultData {
  parameter: {
    latitude: number;
    longitude: number;
    radius_meter: number;
    kategori: string;
  };
  umkm_sejenis: {
    jumlah: number;
    terdekat: UmkmItem[];
    daftar: UmkmItem[];
    /** jumlah UMKM sejenis yang koordinatnya hanya tingkat kelurahan */
    koordinat_kelurahan: number;
  };
  proximity: ProximityResult;
}

export interface CalonUsahaUIProps {
  currentStep: 1 | 2 | 3;
  selectedCategory: string | null;
  onSelectCategory: (kategori: string) => void;
  candidatePoint: { lat: number; lng: number } | null;
  radiusMeters: number;
  onRadiusChange: (radius: number) => void;
  guardrailWarning: string | null;
  onDismissWarning: () => void;
  isAnalyzing: boolean;
  analysisData: AnalysisResultData | null;
  isCategoryModalOpen: boolean;
  onToggleCategoryModal: () => void;
  onSetCategoryModalOpen?: (open: boolean) => void;
  isResultPanelOpen: boolean;
  onToggleResultPanel: () => void;
  onResetParameters: () => void;
  onRecenterBogor?: () => void;
  onRecenterUser?: () => void;
  locationSearchEntries?: LocationSearchEntry[];
  onSelectSearchLocation?: (entry: LocationSearchEntry) => void;

  // Panel Sisi Kiri (Informasi UMKM Sejenis seperti Map Pengunjung)
  isLeftPanelOpen: boolean;
  onToggleLeftPanel: () => void;
  competitorSidebarState: "LIST" | "DETAIL";
  onSetCompetitorSidebarState: (state: "LIST" | "DETAIL") => void;
  selectedCompetitor: UmkmItem | null;
  competitorList: UmkmItem[];
  onSelectCompetitor: (umkm: UmkmItem) => void;
  onRecenterCompetitor?: (umkm: UmkmItem) => void;

  // Layers Control (Sama seperti Map Pengunjung)
  isLayersOpen: boolean;
  onToggleLayers: () => void;
  isGuideOpen: boolean;
  onToggleGuide: () => void;
  onCloseGuide: () => void;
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

  // Zoom In/Out
  onZoomIn?: () => void;
  onZoomOut?: () => void;
}

export function CalonUsahaUI({
  currentStep,
  selectedCategory,
  onSelectCategory,
  candidatePoint,
  radiusMeters,
  onRadiusChange,
  guardrailWarning,
  onDismissWarning,
  isAnalyzing,
  analysisData,
  isCategoryModalOpen,
  onToggleCategoryModal,
  onSetCategoryModalOpen,
  isResultPanelOpen,
  onToggleResultPanel,
  onResetParameters,
  onRecenterBogor,
  onRecenterUser,
  locationSearchEntries = [],
  onSelectSearchLocation,
  isLeftPanelOpen,
  onToggleLeftPanel,
  competitorSidebarState,
  onSetCompetitorSidebarState,
  selectedCompetitor,
  competitorList,
  onSelectCompetitor,
  onRecenterCompetitor,
  isLayersOpen,
  onToggleLayers,
  isGuideOpen,
  onToggleGuide,
  onCloseGuide,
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
  onZoomIn,
  onZoomOut,
}: CalonUsahaUIProps) {
  const backHref = useMapBackHref();
  const [competitorSearchKeyword, setCompetitorSearchKeyword] = useState("");
  const [isLocationHintOpen, setIsLocationHintOpen] = useState(true);

  const activeCategoryToken = selectedCategory
    ? KATEGORI_RINTIK[selectedCategory] || { warna: "var(--brand-orange)", nama: selectedCategory }
    : null;

  const categorySelectOptions = useMemo<SelectOption<string>[]>(
    () =>
      Object.values(KATEGORI_RINTIK).map((cat) => ({
        value: cat.id,
        triggerLabel: cat.nama,
        label: cat.nama,
        dotColor: cat.warna,
      })),
    []
  );

  // Filter daftar kompetitor jika pengguna mengetik di panel pencarian sisi kiri
  const filteredCompetitors = useMemo(() => {
    if (!competitorSearchKeyword.trim()) return competitorList;
    const kw = competitorSearchKeyword.toLowerCase().trim();
    return competitorList.filter(
      (c) =>
        c.nama_umkm.toLowerCase().includes(kw) ||
        (c.kelurahan && c.kelurahan.toLowerCase().includes(kw)) ||
        (c.kecamatan && c.kecamatan.toLowerCase().includes(kw)) ||
        (c.deskripsi_produk && c.deskripsi_produk.toLowerCase().includes(kw))
    );
  }, [competitorList, competitorSearchKeyword]);

  // Auto-dismiss notifikasi di luar Bogor setelah 4 detik
  useEffect(() => {
    if (!guardrailWarning) return;
    const timer = setTimeout(() => {
      onDismissWarning();
    }, 4000);
    return () => clearTimeout(timer);
  }, [guardrailWarning, onDismissWarning]);

  const isDaftarUmkmVisible = Boolean(
    analysisData && analysisData.umkm_sejenis.jumlah > 0 && !isLeftPanelOpen
  );

  return (
    <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden font-[var(--font-sans)]">
      {/* 1. TOP NAVIGATION & STEP PROGRESS BAR */}
      <div className="absolute top-2.5 sm:top-3 left-2.5 sm:left-3 right-2.5 sm:right-auto pointer-events-none z-30 flex flex-col lg:flex-row lg:items-center gap-1.5 max-w-[calc(100vw-20px)] sm:max-w-[calc(100vw-24px)]">
        {/* ROW 1: Back Button + Stepper Pill + Mobile Panduan (?) + (Mobile-only Hasil Button) */}
        <div className="flex items-center gap-1.5 w-full sm:w-auto pointer-events-auto">
          {/* A. STANDALONE BUTTON KEMBALI */}
          <Link
            href={backHref}
            scroll={false}
            onClick={armLandingReturn}
            title="Kembali ke halaman sebelumnya"
            className="flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 md:w-9 md:h-9 rounded-full bg-[var(--bg-surface-white)] shadow-md border border-[var(--border-subtle)] hover:bg-[var(--color-bg)] active:scale-[0.98] text-[var(--ink-primary)] transition-colors shrink-0 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <ChevronLeft className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
          </Link>

          {/* B. INFO BAR PILL - wrap snugly, no empty void */}
          <div className="inline-flex w-auto min-w-0 shrink items-center bg-[var(--bg-surface-white)] rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 shadow-md border border-[var(--border-subtle)] gap-1.5 sm:gap-2">
            <div className="flex items-center gap-1.5 shrink-0">
              <Store className="w-3.5 h-3.5 text-[var(--brand-orange)] shrink-0" />
              <span className="text-xs sm:text-[13px] font-bold text-[var(--ink-primary)] hidden md:inline">
                Riset Usaha
              </span>
            </div>

            <div className="h-3.5 w-px bg-[var(--border-subtle)] shrink-0 hidden md:block" />

            {/* Stepper Pill */}
            <div className="flex items-center gap-1 text-[11px] sm:text-xs font-bold px-2 sm:px-2.5 py-0.5 rounded-full bg-[var(--color-bg)] text-[var(--brand-red)] min-w-0 whitespace-nowrap truncate">
              <span className="truncate">
                {currentStep === 1 && "Langkah 1: Pilih Kategori"}
                {currentStep === 2 && "Langkah 2: Tentukan Titik"}
                {currentStep === 3 && "Langkah 3: Atur Buffer"}
              </span>
            </div>
          </div>

          {/* B.1 MOBILE-ONLY PANDUAN (?) BUTTON */}
          <button
            type="button"
            onClick={onToggleGuide}
            aria-label="Panduan Penggunaan"
            aria-expanded={isGuideOpen}
            title="Panduan Penggunaan & Legenda"
            className={`sm:hidden ml-auto flex items-center justify-center w-9 h-9 rounded-full shadow-md border transition-colors shrink-0 active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${
              isGuideOpen
                ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)]"
                : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
            }`}
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          {/* B.2 MOBILE-ONLY HASIL BUTTON */}
          {analysisData && !isResultPanelOpen && (
            <button
              type="button"
              onClick={onToggleResultPanel}
              className="sm:hidden flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-[var(--brand-red)] text-white shadow-md text-[11px] font-bold transition-colors shrink-0 active:scale-95 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <BarChart2 className="w-3.5 h-3.5" />
              <span>Hasil ({analysisData.umkm_sejenis.jumlah})</span>
            </button>
          )}
        </div>

        {/* ROW 2: Category Selector + Search Lokasi + Buffer Range (Wraps cleanly on mobile, fits compactly on desktop) */}
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 py-0.5 sm:py-0 pointer-events-auto">
          <div className="flex items-center gap-1.5 w-full sm:w-auto flex-nowrap">
            {/* C. DROPDOWN MODERN PILIH KATEGORI */}
            <Select
              value={selectedCategory ?? ""}
              onChange={onSelectCategory}
              options={categorySelectOptions}
              leadingIcon={<Store className="w-3.5 h-3.5" />}
              menuTitle="Pilih Kategori Usaha"
              ariaLabel="Pilih Kategori Usaha"
              placeholder="Pilih Kategori"
              title="Pilih Kategori Usaha"
              open={isCategoryModalOpen}
              onOpenChange={(next) => {
                if (onSetCategoryModalOpen) {
                  onSetCategoryModalOpen(next);
                } else if (next !== isCategoryModalOpen) {
                  onToggleCategoryModal();
                }
              }}
              minMenuWidth={210}
              triggerClassName={`gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full shadow-md text-xs font-bold shrink-0 touch-manipulation cursor-pointer ${
                selectedCategory
                  ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)] hover:bg-[var(--brand-orange-hover)]"
                  : "bg-[var(--brand-red)] text-[var(--ink-on-dark)] border-[var(--brand-red)] hover:bg-[var(--brand-red-dark)]"
              }`}
            />

            {/* C.2 PENCARIAN LOKASI CEPAT (Kecamatan, Kelurahan, Jalan, Sekolah) */}
            {onSelectSearchLocation && (
              <LocationSearchControl
                entries={locationSearchEntries}
                compact={Boolean(candidatePoint)}
                onSelectLocation={onSelectSearchLocation}
              />
            )}
          </div>

          {/* D. BAR PENENTUAN BUFFER / RADIUS */}
          {candidatePoint && (
            <div className="bg-[var(--bg-surface-white)] rounded-full px-2.5 sm:px-3 py-1 sm:py-1.5 shadow-md border border-[var(--border-subtle)] flex items-center justify-between sm:justify-start gap-1.5 sm:gap-2 w-full sm:w-auto shrink-0">
              <div className="flex items-center gap-1 shrink-0">
                <Sliders className="w-3.5 h-3.5 text-[var(--brand-orange)] shrink-0" />
                <span className="text-[11px] sm:text-xs font-bold text-[var(--ink-primary)] whitespace-nowrap tabular-nums">
                  Buffer: {radiusMeters >= 1000 ? `${radiusMeters / 1000} KM` : `${radiusMeters} m`}
                </span>
              </div>

              <input
                type="range"
                min="250"
                max="5000"
                step="250"
                value={radiusMeters}
                onChange={(e) => onRadiusChange(Number(e.target.value))}
                aria-label="Atur radius buffer analisis"
                className="flex-1 min-w-[28px] sm:flex-none sm:w-14 xl:w-20 sm:shrink-0 accent-[var(--brand-orange)] cursor-pointer h-1.5 bg-slate-200 rounded-lg appearance-none"
              />

              <div className="flex gap-1 shrink-0">
                {[250, 500, 1000, 2500, 5000].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => onRadiusChange(r)}
                    className={`min-w-[28px] sm:min-w-[34px] text-center px-1.5 sm:px-2 py-0.5 text-[10px] sm:text-[11px] font-bold rounded-full border transition-colors whitespace-nowrap focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${
                      radiusMeters === r
                        ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)] shadow-xs"
                        : "bg-[var(--color-bg)] text-[var(--ink-secondary)] border-[var(--border-subtle)] hover:bg-[var(--border-cream)]"
                    }`}
                  >
                    {r >= 1000 ? `${r / 1000}KM` : `${r}m`}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 2. ONBOARDING SPOTLIGHT TOOLTIPS (Mockup Map-Calon UMKM-1, 2, 3) */}
      {/* Tooltip Langkah 1: Pilih Kategori */}
      {currentStep === 1 && !guardrailWarning && !isCategoryModalOpen && !isGuideOpen && (
        <div className="absolute top-24 lg:top-14 left-1/2 -translate-x-1/2 pointer-events-auto z-20 max-w-[calc(100vw-24px)]">
          <button
            type="button"
            onClick={onToggleCategoryModal}
            className="bg-[var(--brand-red)] hover:bg-[var(--brand-red-dark)] text-[var(--ink-on-dark)] px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow-lg flex items-center gap-1.5 border-2 border-[var(--color-white)] whitespace-nowrap max-w-full cursor-pointer active:scale-[0.98] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <Store className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate whitespace-nowrap">Pilih Kategori di kiri atas</span>
          </button>
        </div>
      )}

      {/* Tooltip Langkah 2: Titik Lokasi (Sembunyikan jika notifikasi guardrail sedang aktif) */}
      {currentStep === 2 && !guardrailWarning && (
        <div className="absolute top-24 lg:top-14 left-1/2 -translate-x-1/2 pointer-events-auto z-20 max-w-[calc(100vw-24px)]">
          <div className="bg-[var(--brand-orange)] text-[var(--ink-on-dark)] px-3.5 py-1.5 rounded-full text-xs font-extrabold shadow-xl flex items-center gap-1.5 border-2 border-[var(--color-white)] whitespace-nowrap">
            <MapPin className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">Cari Titik Lokasi UMKM-Mu (Klik pada peta Kota Bogor)</span>
          </div>
        </div>
      )}

      {/* Tooltip Langkah 3: Atur Buffer */}
      {currentStep === 3 && !analysisData && !isAnalyzing && (
        <div className="absolute top-24 lg:top-14 left-3 pointer-events-auto">
          <div className="bg-[var(--color-primary)] text-[var(--ink-primary)] px-3 py-1.5 rounded-full text-xs font-bold shadow-md border border-[var(--border-cream)]">
            Atur Buffer untuk Dianalisis
          </div>
        </div>
      )}

      {/* 3. GUARDRAIL WARNING TOOLTIPS (Mockup Belum Pilih Kategori / Titik / Luar Bogor) */}
      {guardrailWarning && (
        <div className="absolute top-24 lg:top-14 left-1/2 -translate-x-1/2 pointer-events-auto z-50 max-w-[calc(100vw-24px)]">
          <div className="bg-[var(--brand-red)] text-white px-3.5 py-2 rounded-2xl shadow-2xl flex items-center gap-2 text-xs font-bold border-2 border-white/80 animate-in fade-in slide-in-from-top-2 duration-150">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span className="leading-tight">{guardrailWarning}</span>
            <button
              type="button"
              onClick={onDismissWarning}
              className="ml-1 p-1 hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white rounded-full transition-colors shrink-0"
              title="Tutup Notifikasi"
            >
              <X className="w-3.5 h-3.5 text-white" />
            </button>
          </div>
        </div>
      )}

      {/* 5. BOTTOM-CENTER FLOATING LEGEND & POPOVER PILIH TITIK LOKASI LAIN */}
      {candidatePoint && (
        <div
          className={`absolute bottom-6 sm:bottom-7 pointer-events-none flex flex-col z-20 max-w-[calc(100vw-24px)] gap-2 ${
            isResultPanelOpen
              ? "left-3 right-[104px] items-start sm:right-auto sm:left-3 sm:translate-x-0 sm:items-start lg:left-1/2 lg:-translate-x-1/2 lg:items-center"
              : isLeftPanelOpen
                ? "left-3 right-[104px] items-start sm:left-auto sm:right-3 sm:translate-x-0 sm:items-end lg:left-1/2 lg:-translate-x-1/2 lg:right-auto lg:items-center"
                : "left-3 right-[104px] items-start sm:right-auto sm:left-1/2 sm:-translate-x-1/2 sm:items-center"
          }`}
        >
          {isLocationHintOpen && (
            <div
              role="status"
              className={`pointer-events-auto relative bg-[var(--bg-surface-white)] text-[var(--ink-primary)] px-3 py-2 rounded-xl shadow-lg border border-[var(--border-cream)] flex items-center gap-2 max-w-[calc(100vw-24px)] sm:max-w-sm animate-in fade-in slide-in-from-bottom-2 duration-150 motion-reduce:animate-none ${
                isDaftarUmkmVisible
                  ? isResultPanelOpen
                    ? "mb-12 lg:mb-0"
                    : "mb-12 sm:mb-0"
                  : ""
              }`}
            >
              <span className="w-6 h-6 rounded-full bg-[var(--color-bg)] border border-[var(--border-cream)] flex items-center justify-center shrink-0">
                <MousePointerClick className="w-3.5 h-3.5 text-[var(--brand-orange)]" />
              </span>
              <p className="text-[11px] font-medium text-[var(--ink-secondary)] leading-snug">
                <span className="font-bold text-[var(--ink-primary)]">Ingin pilih titik lokasi lain?</span>{" "}
                Klik wilayah mana saja di peta atau geser pin kandidat.
              </p>
              <button
                type="button"
                onClick={() => setIsLocationHintOpen(false)}
                className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--color-bg)] transition-colors shrink-0 cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                title="Tutup keterangan"
                aria-label="Tutup keterangan pilih titik lokasi lain"
              >
                <X className="w-3 h-3" />
              </button>
              <span
                aria-hidden="true"
                className="hidden sm:block absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-2.5 h-2.5 rotate-45 bg-[var(--bg-surface-white)] border-r border-b border-[var(--border-cream)]"
              />
            </div>
          )}

          <div className="pointer-events-auto bg-[var(--bg-surface-white)] px-2.5 sm:px-3 py-1.5 rounded-2xl sm:rounded-full shadow-lg border border-[var(--border-subtle)] flex flex-wrap sm:flex-nowrap items-center gap-x-2.5 gap-y-1 sm:gap-3 text-[10.5px] sm:text-xs font-semibold sm:whitespace-nowrap">
            <div className="flex items-center gap-1 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-[var(--brand-orange)] border border-[var(--color-white)] shrink-0" />
              <span className="text-[var(--ink-primary)]">
                <span className="hidden sm:inline">Titik </span>Kandidat
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span
                className="w-2.5 h-2.5 rounded-full border border-[var(--color-white)] shrink-0"
                style={{
                  backgroundColor: activeCategoryToken?.warna || "var(--cat-kuliner)",
                }}
              />
              <span className="text-[var(--ink-primary)]">
                <span className="hidden sm:inline">UMKM </span>Sejenis ({selectedCategory})
              </span>
            </div>

            <div className="flex items-center gap-1 shrink-0" title="Fasilitas Pendidikan / Sekolah">
              <MiniSchoolIcon size={13} />
              <span className="text-[var(--ink-primary)]">Sekolah</span>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full border-2 border-dashed border-[var(--brand-orange)] shrink-0" />
              <span className="text-[var(--ink-muted)]">
                <span className="hidden sm:inline">Radius </span>{radiusMeters >= 1000 ? `${radiusMeters / 1000} KM` : `${radiusMeters} m`}
              </span>
            </div>

            <button
              type="button"
              onClick={() => setIsLocationHintOpen((prev) => !prev)}
              className={`ml-0.5 p-0.5 rounded-full transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                isLocationHintOpen
                  ? "bg-[var(--color-bg)] text-[var(--brand-orange)]"
                  : "text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--color-bg)]"
              }`}
              title={isLocationHintOpen ? "Sembunyikan keterangan ubah titik" : "Tampilkan keterangan ubah titik"}
              aria-label="Toggle keterangan pilih titik lokasi lain"
            >
              <Info className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 6. TOP-RIGHT BUTTONS: PANDUAN (?) + 'HASIL' (Desktop/Tablet) */}
      <div className="hidden sm:flex absolute top-3 right-3 pointer-events-auto items-center gap-2 z-40">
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

        {analysisData && !isResultPanelOpen && (
          <button
            type="button"
            onClick={onToggleResultPanel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--brand-red)] hover:bg-[var(--brand-red-dark)] text-white shadow-lg text-xs font-extrabold transition-colors cursor-pointer active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] border border-white/20"
            title="Buka Papan Hasil Analisis Spasial"
          >
            <BarChart2 className="w-3.5 h-3.5" />
            <span>Hasil ({analysisData.umkm_sejenis.jumlah})</span>
          </button>
        )}
      </div>

      {/* 7. RIGHT FLOATING PANEL: HASIL ANALISIS SPASIAL (Map-Calon UMKM-Hasil analisis spasial) */}
      {isResultPanelOpen && analysisData && (
        <>
          {/* Backdrop Mobile untuk Hasil Analisis */}
          <div
            className="fixed inset-0 bg-black/40 z-40 sm:hidden pointer-events-auto animate-in fade-in duration-150"
            onClick={onToggleResultPanel}
          />
          <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto bottom-3 sm:bottom-3.5 sm:top-[84px] lg:top-[52px] sm:right-3 w-auto sm:w-[265px] lg:w-[275px] xl:w-[290px] max-h-[82dvh] sm:max-h-none bg-[var(--bg-surface-white)] rounded-2xl shadow-lg border border-[var(--border-subtle)] flex flex-col pointer-events-auto overflow-hidden z-50 animate-in fade-in duration-200">
          {/* Header & Step Checklist */}
          <div className="px-3.5 py-2.5 bg-[var(--color-bg)] border-b border-[var(--border-cream)] space-y-1 shrink-0">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-[var(--brand-red)]">
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded-full bg-[var(--brand-red)] text-white flex items-center justify-center text-[8.5px]">
                    ✓
                  </span>
                  <span>Jenis usaha</span>
                </span>
                <span className="w-1 h-1 rounded-full bg-[var(--brand-red)] opacity-50" />
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded-full bg-[var(--brand-red)] text-white flex items-center justify-center text-[8.5px]">
                    ✓
                  </span>
                  <span>Titik</span>
                </span>
                <span className="w-1 h-1 rounded-full bg-[var(--brand-red)] opacity-50" />
                <span className="flex items-center gap-1">
                  <span className="w-3.5 h-3.5 rounded-full bg-[var(--brand-red)] text-white flex items-center justify-center text-[8.5px]">
                    ✓
                  </span>
                  <span>Radius</span>
                </span>
              </div>

              <button
                type="button"
                onClick={onToggleResultPanel}
                className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer"
                title="Tutup Panel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div>
              <h2 className="text-[15px] font-extrabold text-[var(--brand-red)] leading-tight">
                Hasil analisis spasial
              </h2>
              <p className="text-[11px] text-[var(--ink-muted)] font-medium mt-0.5 truncate">
                {selectedCategory} · {candidatePoint?.lat.toFixed(5)} ; {candidatePoint?.lng.toFixed(5)} · radius {radiusMeters >= 1000 ? `${radiusMeters / 1000} KM` : `${radiusMeters} meter`}
              </p>
            </div>
          </div>

          {/* Result Content */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y rintik-scroll p-3 space-y-2.5 text-xs">
            {/* Card Utama: Jumlah UMKM Sejenis */}
            <div className="p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--border-cream)] text-center">
              <div className="text-[1.75rem] leading-none font-black text-[var(--brand-red)] tabular-nums">
                {analysisData.umkm_sejenis.jumlah}
              </div>
              <div className="text-[11.5px] font-bold text-[var(--ink-primary)] mt-1">
                UMKM Sejenis ({selectedCategory}) dalam radius {radiusMeters >= 1000 ? `${radiusMeters / 1000} KM` : `${radiusMeters} meter`}
              </div>
            </div>

            {/* Proximity Analysis (PRD FR-17): hanya objek yang tersedia di dataset final */}
            {(() => {
              const p = analysisData.proximity;
              const jalanText = p.jalan_terdekat
                ? formatJarak(p.jalan_terdekat.jarak_meter)
                : p.jalanTersedia
                ? "Tidak ditemukan"
                : "Tidak dapat dihitung";
              const jalanSub = p.jalan_terdekat
                ? p.jalan_terdekat.nama || p.jalan_terdekat.kelas || "Jalan tanpa nama"
                : p.jalanTersedia
                ? "Tidak ada segmen jalan"
                : "Data jalan belum dapat dimuat";
              const sekolahText = p.sekolah_terdekat
                ? formatJarak(p.sekolah_terdekat.jarak_meter)
                : p.sekolahTersedia
                ? "Tidak ditemukan"
                : "Tidak dapat dihitung";
              const sekolahSub = p.sekolah_terdekat
                ? `${p.sekolah_terdekat.nama}${p.sekolah_terdekat.jenis ? ` (${p.sekolah_terdekat.jenis})` : ""}`
                : p.sekolahTersedia
                ? "Tidak ada data sekolah"
                : "Data sekolah belum dapat dimuat";
              return (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2.5 rounded-xl bg-white border border-[var(--border-subtle)] shadow-sm min-w-0">
                      <span className="text-[11px] font-bold text-[var(--ink-muted)] block truncate">
                        Jalan Terdekat
                      </span>
                      <div className="text-sm font-extrabold text-[var(--ink-primary)] mt-0.5 tabular-nums">
                        {jalanText}
                      </div>
                      <span className="text-[11px] text-[var(--ink-muted)] block truncate" title={jalanSub}>
                        {jalanSub}
                      </span>
                    </div>

                    <div className="p-2.5 rounded-xl bg-white border border-[var(--border-subtle)] shadow-sm min-w-0">
                      <span className="text-[11px] font-bold text-[var(--ink-muted)] block truncate">
                        Sekolah Terdekat
                      </span>
                      <div className="text-sm font-extrabold text-[var(--ink-primary)] mt-0.5 tabular-nums">
                        {sekolahText}
                      </div>
                      <span className="text-[11px] text-[var(--ink-muted)] block truncate" title={sekolahSub}>
                        {sekolahSub}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between px-2.5 py-2 rounded-xl bg-white border border-[var(--border-subtle)] text-[11.5px]">
                    <span className="font-bold text-[var(--ink-muted)]">Sekolah dalam radius</span>
                    <span className="font-extrabold text-[var(--ink-primary)] tabular-nums">
                      {p.sekolah_dalam_radius != null
                        ? `${p.sekolah_dalam_radius.toLocaleString("id-ID")} lokasi`
                        : "Tidak dapat dihitung"}
                    </span>
                  </div>
                </>
              );
            })()}

            {/* List UMKM Sejenis Terdekat (Interactive - Menampilkan info ke panel kiri seperti ss2) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11.5px] font-bold text-[var(--ink-muted)] block">
                  UMKM Sejenis Terdekat
                </span>
                {analysisData.umkm_sejenis.jumlah > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onSetCompetitorSidebarState("LIST");
                      if (!isLeftPanelOpen) onToggleLeftPanel();
                    }}
                    className="inline-flex items-center gap-0.5 text-[11px] font-bold text-[var(--brand-red)] hover:underline focus-visible:ring-1 focus-visible:ring-[var(--focus-ring)] rounded cursor-pointer transition-colors"
                  >
                    <span>Lihat semua ({analysisData.umkm_sejenis.jumlah})</span>
                    <ChevronRight className="w-3 h-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="space-y-1.5">
                {(analysisData.umkm_sejenis.terdekat && analysisData.umkm_sejenis.terdekat.length > 0
                  ? analysisData.umkm_sejenis.terdekat
                  : analysisData.umkm_sejenis.daftar?.slice(0, 5) || []
                ).map((comp, idx) => {
                  const isSelected = selectedCompetitor?.id_umkm === comp.id_umkm;
                  return (
                    <button
                      key={comp.id_umkm || idx}
                      type="button"
                      onClick={() => onSelectCompetitor(comp)}
                      title={`Klik untuk melihat detail ${comp.nama_umkm}`}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl border text-left transition-colors active:scale-[0.99] cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                        isSelected
                          ? "bg-[var(--color-bg)] border-[var(--brand-orange)] shadow-xs"
                          : "bg-white border-[var(--border-subtle)] hover:border-[var(--brand-orange)] hover:bg-[var(--color-bg)]"
                      }`}
                    >
                      <div className="flex items-center gap-2 truncate pr-2">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 transition-colors ${
                            isSelected
                              ? "bg-[var(--brand-orange)] ring-2 ring-orange-200"
                              : "bg-[var(--brand-red)]"
                          }`}
                        />
                        <span
                          className={`truncate text-[11.5px] ${
                            isSelected
                              ? "text-[var(--brand-red)] font-bold"
                              : "font-semibold text-[var(--ink-primary)]"
                          }`}
                        >
                          {comp.nama_umkm}
                        </span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[var(--brand-red)] font-bold text-[11.5px] tabular-nums">
                          {comp.jarak_meter != null ? `± ${formatJarak(comp.jarak_meter)}` : "—"}
                        </span>
                        <ChevronRight className="w-3.5 h-3.5 text-[var(--ink-muted)]" />
                      </div>
                    </button>
                  );
                })}

                {analysisData.umkm_sejenis.jumlah === 0 && (
                  <div className="p-2.5 text-center text-[var(--ink-muted)] bg-white rounded-xl border border-[var(--border-subtle)] text-[11.5px]">
                    Tidak ada UMKM sejenis dalam radius ini.
                  </div>
                )}
              </div>
            </div>

            {/* Mandatory Objective Ethical Disclaimer (PRD 9.10) */}
            <div className="p-2.5 rounded-xl bg-[var(--color-bg)] border border-[var(--color-primary)] text-[var(--ink-primary)] text-[11px] leading-snug flex gap-2">
              <Info className="w-3.5 h-3.5 text-[var(--brand-orange)] shrink-0 mt-0.5" />
              <span>
                Informasi pendukung dari {TOTAL_UMKM_VALID.toLocaleString("id-ID")} data UMKM (dikumpulkan {TANGGAL_VALIDASI_DATASET}), bukan penilaian kelayakan lokasi.
                {analysisData.umkm_sejenis.koordinat_kelurahan > 0 && (
                  <>
                    {" "}
                    {analysisData.umkm_sejenis.koordinat_kelurahan.toLocaleString("id-ID")} dari{" "}
                    {analysisData.umkm_sejenis.jumlah.toLocaleString("id-ID")} UMKM sejenis memakai koordinat
                    perkiraan (tingkat kelurahan / ruas jalan), sehingga jaraknya bersifat perkiraan.
                  </>
                )}{" "}
                Data stasiun dan terminal belum tersedia sehingga tidak dianalisis.
              </span>
            </div>
          </div>

          {/* Action Button: Ubah Parameter */}
          <div className="px-3 py-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-2.5 bg-[var(--color-bg)] border-t border-[var(--border-cream)] space-y-1.5 shrink-0">
            <p className="flex items-center justify-center gap-1 text-[11px] font-medium text-[var(--ink-secondary)] text-center">
              <MapPin className="w-3 h-3 text-[var(--brand-orange)] shrink-0" />
              <span>Klik wilayah lain di peta atau geser pin untuk pindah titik</span>
            </p>
            <button
              type="button"
              onClick={onResetParameters}
              className="w-full py-2 rounded-xl bg-[var(--brand-orange)] hover:bg-[var(--brand-orange-hover)] text-[var(--ink-on-dark)] text-xs font-bold transition-colors flex items-center justify-center gap-1.5 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Ubah parameter</span>
            </button>
          </div>
        </div>
        </>
      )}

      {/* 7. LEFT FLOATING PANEL: INFORMASI UMKM SEJENIS (SEPERTI MAP PENGUNJUNG SS4) */}
      {isLeftPanelOpen && candidatePoint && (
        <div className="absolute top-[126px] sm:top-[84px] lg:top-[52px] left-0 sm:left-3 right-0 sm:right-auto bottom-0 sm:bottom-3.5 w-full max-w-full sm:max-w-[275px] md:max-w-[285px] lg:max-w-[290px] xl:max-w-[305px] bg-[var(--bg-surface-white)] sm:rounded-2xl shadow-lg border-t sm:border border-[var(--border-subtle)] flex flex-col pointer-events-auto overflow-hidden z-30 animate-in fade-in slide-in-from-left-4 duration-200">
          {/* STATE 1: LIST VIEW (SESUAI SS2) */}
          {(competitorSidebarState === "LIST" || !selectedCompetitor) && (
            <div className="flex flex-col flex-1 min-h-0">
              {/* Header Panel */}
              <div className="p-3 bg-[var(--color-bg)] border-b border-[var(--border-cream)] flex items-start justify-between gap-2 shrink-0">
                <div className="min-w-0">
                  <h2 className="text-sm font-bold text-[var(--ink-primary)] leading-snug">
                    {competitorList.length.toLocaleString("id-ID")} UMKM sejenis dalam radius
                  </h2>
                  <p className="text-[11px] text-[var(--ink-muted)] mt-0.5">
                    Diurutkan dari yang terdekat ke titik kandidat
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onToggleLeftPanel}
                  className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--border-cream)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] transition-colors cursor-pointer shrink-0"
                  title="Tutup Panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Pencarian di dalam daftar UMKM sejenis */}
              <div className="p-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-white)] shrink-0">
                <div className="flex items-center bg-[var(--color-bg)] rounded-xl px-2.5 py-1.5 border border-[var(--border-subtle)] gap-1.5">
                  <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
                  <input
                    type="text"
                    value={competitorSearchKeyword}
                    onChange={(e) => setCompetitorSearchKeyword(e.target.value)}
                    placeholder="Cari UMKM, kelurahan, ke..."
                    className="w-full text-xs bg-transparent outline-none focus:outline-none focus-visible:outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]"
                  />
                  {competitorSearchKeyword && (
                    <button
                      type="button"
                      onClick={() => setCompetitorSearchKeyword("")}
                      className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] p-0.5 rounded-full"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>

              {/* Scrollable UMKM Card List (Screenshot 2) */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y rintik-scroll p-2.5 space-y-2">
                {filteredCompetitors.length === 0 ? (
                  <div className="p-5 text-center text-[var(--ink-muted)] text-xs">
                    Tidak ada UMKM sejenis yang cocok dengan pencarian di dalam radius ini.
                  </div>
                ) : (
                  filteredCompetitors.map((item, idx) => {
                    const catToken = KATEGORI_RINTIK[item.kategori] || {
                      warna: "var(--brand-orange)",
                      nama: item.kategori,
                    };
                    const isSelected = selectedCompetitor?.id_umkm === item.id_umkm;

                    return (
                      <div
                        key={item.id_umkm || idx}
                        onClick={() => onSelectCompetitor(item)}
                        className={`group flex flex-col gap-1 p-2.5 rounded-xl border transition-colors cursor-pointer shadow-sm active:scale-[0.99] ${
                          isSelected
                            ? "bg-[var(--color-bg)] border-[var(--brand-orange)] ring-1 ring-[var(--brand-orange)]"
                            : "bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)] border-[var(--border-subtle)] hover:border-[var(--brand-orange)]"
                        }`}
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

              {/* Panel Footer */}
              <div className="p-2 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:pb-2 bg-[var(--color-bg)] border-t border-[var(--border-cream)] text-center text-[11px] text-[var(--ink-muted)] font-medium shrink-0">
                Menampilkan {Math.min(filteredCompetitors.length, 50)} dari {competitorList.length.toLocaleString("id-ID")} UMKM · Data tervalidasi 23 Sep 2026
              </div>
            </div>
          )}

          {/* STATE 2: DETAIL VIEW (Map Pengunjung-3 Style) */}
          {competitorSidebarState === "DETAIL" && selectedCompetitor && (
            <div className="flex flex-col flex-1 min-h-0">
              {/* Back Link & Close */}
              <div className="p-2.5 bg-[var(--color-bg)] border-b border-[var(--border-cream)] flex items-center justify-between shrink-0">
                <button
                  type="button"
                  onClick={() => onSetCompetitorSidebarState("LIST")}
                  className="flex items-center gap-1 text-xs font-bold text-[var(--brand-red)] hover:underline focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Hasil pencarian ({competitorList.length})</span>
                </button>
                <button
                  type="button"
                  onClick={onToggleLeftPanel}
                  className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--border-cream)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                  title="Tutup Panel"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Detail Content */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y rintik-scroll p-3 space-y-3">
                {/* Title & Category Badge */}
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-[15px] font-extrabold text-[var(--ink-primary)] leading-snug">
                      {selectedCompetitor.nama_umkm}
                    </h2>
                    <span
                      style={{
                        backgroundColor:
                          KATEGORI_RINTIK[selectedCompetitor.kategori]?.warna || "var(--brand-orange)",
                        color: "var(--color-white)",
                      }}
                      className="text-[10.5px] font-bold px-2 py-0.5 rounded-full shrink-0"
                    >
                      {selectedCompetitor.kategori}
                    </span>
                  </div>
                  <UmkmRatingHarga umkm={selectedCompetitor} />
                </div>

                {/* Highlight Jarak dari Calon Lokasi Usaha */}
                <div className="p-2.5 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <MapPin className="w-3.5 h-3.5 text-[var(--brand-red)] shrink-0" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold text-[var(--ink-secondary)] block">
                        Jarak dari Titik Calon Usaha
                      </span>
                      <span className="text-sm font-extrabold text-[var(--brand-red)] tabular-nums">
                        ± {selectedCompetitor.jarak_meter != null ? `${selectedCompetitor.jarak_meter} meter` : "Dalam radius"}
                      </span>
                    </div>
                  </div>
                  <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-full bg-white text-[var(--brand-orange)] border border-orange-200 shrink-0">
                    UMKM Sejenis
                  </span>
                </div>

                <UmkmDetail umkm={selectedCompetitor} />
              </div>

              {/* Action Buttons */}
              <div className="p-2.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-2.5 bg-[var(--color-bg)] border-t border-[var(--border-cream)] flex gap-2 shrink-0">
                {onRecenterCompetitor && (
                  <button
                    type="button"
                    onClick={() => onRecenterCompetitor(selectedCompetitor)}
                    className="flex-1 py-2 rounded-xl bg-[var(--brand-orange)] hover:bg-[var(--brand-orange-hover)] text-[var(--ink-on-dark)] text-xs font-bold transition-colors flex items-center justify-center gap-1.5 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Pusatkan di peta</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onSetCompetitorSidebarState("LIST")}
                  className="px-3 py-2 rounded-xl bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)] border border-[var(--border-subtle)] text-[var(--ink-primary)] text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                >
                  Lihat semua
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 8. BUTTON 'DAFTAR UMKM' DI SEBELAH KIRI BAWAH (DI ATAS BAR LEGENDA AGAR TIDAK BERTUMPUK) */}
      {isDaftarUmkmVisible && analysisData && (
        <div className="absolute bottom-[78px] sm:bottom-[68px] lg:bottom-6 left-3 pointer-events-auto z-20">
          <button
            type="button"
            onClick={() => {
              onSetCompetitorSidebarState("LIST");
              onToggleLeftPanel();
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 sm:py-2 rounded-full bg-[var(--brand-orange)] hover:bg-[var(--brand-orange-hover)] text-white shadow-lg text-xs font-bold transition-colors cursor-pointer active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] border border-white/20"
            title="Buka daftar UMKM sejenis"
          >
            <Store className="w-3.5 h-3.5 text-white" />
            <span>Daftar UMKM ({analysisData.umkm_sejenis.jumlah})</span>
          </button>
        </div>
      )}

      {/* 9. BOTTOM-RIGHT CONTROLS: LAYER DRAWER & MAP ACTIONS (Persis seperti Peta Pengunjung) */}
      <div
        className={`absolute pointer-events-auto flex flex-col items-end gap-2 z-20 ${
          candidatePoint && isLeftPanelOpen && !isResultPanelOpen
            ? "bottom-6 sm:bottom-[68px] lg:bottom-6"
            : "bottom-6"
        } ${
          isResultPanelOpen && analysisData
            ? "right-3 sm:right-[288px] lg:right-[298px] xl:right-[314px]"
            : "right-3"
        }`}
      >
        {/* Layer Peta & Legenda Drawer */}
        {isLayersOpen && (
          <LayerPetaDrawer
            variant="calon-usaha"
            totalUmkmCount={TOTAL_UMKM_VALID}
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

        {/* Controls Container: Layer (atas) + Row [Recenter | Zoom +/- (kanan)] */}
        <div className="flex flex-col items-end gap-1.5">
          {/* Button Layer: tepat di atas button +/- / recenter (Persis seperti Peta Pengunjung) */}
          <button
            type="button"
            onClick={onToggleLayers}
            className={`w-9 h-9 rounded-full shadow-lg border flex items-center justify-center transition-colors active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${
              isLayersOpen
                ? "bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border-[var(--brand-orange)]"
                : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
            }`}
            title="Layer & Legenda Peta"
            aria-label="Layer dan Legenda Peta"
            aria-expanded={isLayersOpen}
          >
            <Layers className="w-4 h-4" />
          </button>

          {/* Bottom Row */}
          <div className="flex items-center gap-1.5 flex-wrap justify-end">
            {/* Button Cek Lokasi Saya (Pusatkan ke Lokasi Pengguna - Serasi dengan Map Pengunjung) */}
            <button
              type="button"
              onClick={onRecenterUser || onRecenterBogor}
              className="w-9 h-9 rounded-full bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)] active:scale-[0.98] text-[var(--ink-primary)] shadow-lg border border-[var(--border-subtle)] flex items-center justify-center transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
              title="Cek Lokasi Saya"
            >
              <Crosshair className="w-4 h-4 text-blue-600" />
            </button>

            {/* Button +/- Zoom In/Out (Persis seperti Peta Pengunjung) */}
            {(onZoomIn || onZoomOut) && (
              <div className="flex flex-col w-9 bg-[var(--bg-surface-white)] rounded-xl shadow-lg border border-[var(--border-subtle)] overflow-hidden">
                <button
                  type="button"
                  onClick={onZoomIn}
                  className="h-8 flex items-center justify-center hover:bg-[var(--color-bg)] active:scale-[0.95] text-[var(--ink-primary)] transition-colors border-b border-[var(--border-subtle)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                  title="Perbesar Peta (+)"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onZoomOut}
                  className="h-8 flex items-center justify-center hover:bg-[var(--color-bg)] active:scale-[0.95] text-[var(--ink-primary)] transition-colors focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                  title="Perkecil Peta (-)"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* 10. MODAL PANDUAN RINGKAS (?) */}
      <MapGuideModal
        isOpen={isGuideOpen}
        variant="calon-usaha"
        onClose={onCloseGuide}
        onOpenLayers={() => {
          if (!isLayersOpen) onToggleLayers();
        }}
      />
    </div>
  );
}

export default CalonUsahaUI;