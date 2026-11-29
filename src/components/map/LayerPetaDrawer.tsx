"use client";

import React from "react";
import { Layers, X } from "lucide-react";
import { KATEGORI_RINTIK } from "@/lib/constants";
import {
  SCHOOL_CAP_BASE_PATH,
  SCHOOL_CAP_TOP_PATH,
  TEARDROP_SVG_PATH,
} from "./MapCustomPins";

export interface LayerPetaDrawerProps {
  variant: "pengunjung" | "calon-usaha";
  totalUmkmCount: number;
  onClose: () => void;
  showUmkm: boolean;
  onToggleShowUmkm: () => void;
  showWilayah: boolean;
  onToggleShowWilayah: () => void;
  showSekolah: boolean;
  onToggleShowSekolah: () => void;
  showJalan: boolean;
  onToggleShowJalan: () => void;
  showPermukiman: boolean;
  onToggleShowPermukiman: () => void;
}

/**
 * Ikon SVG mini pin teardrop sesuai bentuk & warna pin aktual pada GPU WebGL MapLibre.
 */
export function MiniCategoryPinIcon({
  color,
  size = 14,
}: {
  color: string;
  size?: number;
}) {
  const height = Math.round((size * 36) / 28);
  return (
    <svg
      width={size}
      height={height}
      viewBox="0 0 28 36"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d={TEARDROP_SVG_PATH} fill={color} stroke="var(--color-white)" strokeWidth="2" />
      <circle cx="14" cy="14" r="4.8" fill="var(--color-white)" />
    </svg>
  );
}

/**
 * Ikon SVG lingkaran hijau bertoga untuk layer Sekolah & Kampus.
 */
export function MiniSchoolIcon({ size = 16 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="rounded-full bg-[var(--map-school-green)] text-[var(--color-white)] border border-[var(--color-white)] shadow-xs inline-flex items-center justify-center shrink-0"
    >
      <svg
        width={Math.round(size * 0.62)}
        height={Math.round(size * 0.62)}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d={SCHOOL_CAP_TOP_PATH} />
        <path d={SCHOOL_CAP_BASE_PATH} />
      </svg>
    </span>
  );
}

/**
 * Ikon titik biru lokasi pengguna dengan halo lembut.
 */
export function MiniUserDotIcon({ size = 16 }: { size?: number }) {
  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className="rounded-full bg-[var(--map-user-halo)] inline-flex items-center justify-center shrink-0"
    >
      <span className="w-2.5 h-2.5 rounded-full bg-[var(--map-user-blue)] border border-[var(--color-white)] shadow-xs" />
    </span>
  );
}

/**
 * Ikon pin oranye calon lokasi usaha untuk legenda Riset Usaha.
 */
export function MiniCandidatePinIcon({ size = 14 }: { size?: number }) {
  return <MiniCategoryPinIcon color="var(--brand-orange)" size={size} />;
}

/**
 * Simbol kotak poligon Batas Administrasi.
 */
export function MiniWilayahSwatch() {
  return (
    <span
      aria-hidden="true"
      className="w-4 h-2.5 rounded-[3px] border border-[var(--map-wilayah-stroke)] bg-[var(--map-wilayah-fill)] shrink-0"
    />
  );
}

/**
 * Simbol garis Jaringan Jalan.
 */
export function MiniJalanSwatch() {
  return (
    <span
      aria-hidden="true"
      className="w-4 h-[3px] rounded-full bg-[var(--map-jalan-slate)] shrink-0"
    />
  );
}

/**
 * Simbol poligon Area Permukiman.
 */
export function MiniPermukimanSwatch() {
  return (
    <span
      aria-hidden="true"
      className="w-4 h-2.5 rounded-[3px] border border-[var(--map-permukiman-gold)] bg-[var(--map-permukiman-gold)]/20 shrink-0"
    />
  );
}

/**
 * Drawer Layer Peta & Legenda terpadu untuk halaman Peta Pengunjung dan Riset Usaha.
 */
export function LayerPetaDrawer({
  variant,
  totalUmkmCount,
  onClose,
  showUmkm,
  onToggleShowUmkm,
  showWilayah,
  onToggleShowWilayah,
  showSekolah,
  onToggleShowSekolah,
  showJalan,
  onToggleShowJalan,
  showPermukiman,
  onToggleShowPermukiman,
}: LayerPetaDrawerProps) {
  return (
    <div
      role="region"
      aria-label="Pengaturan Layer dan Legenda Peta"
      className="bg-[var(--bg-surface-white)] rounded-2xl shadow-lg border border-[var(--border-subtle)] w-64 sm:w-[272px] max-h-[62dvh] sm:max-h-[68dvh] mb-1 flex flex-col overflow-hidden"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 pt-3 pb-2 shrink-0 bg-[var(--bg-surface-white)]">
        <span className="text-xs font-bold text-[var(--ink-primary)] flex items-center gap-1.5">
          <Layers className="w-3.5 h-3.5 text-[var(--brand-orange)]" />
          <span>Layer peta</span>
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--color-bg)] disabled:opacity-50 focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer transition-colors"
          title="Tutup Layer Peta"
          aria-label="Tutup Layer Peta"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain rintik-scroll px-3.5 py-2.5 space-y-2.5 text-xs">
        {/* Daftar Checkbox Layer (bersih tanpa ikon) */}
        <div className="space-y-2">
          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showUmkm}
              onChange={onToggleShowUmkm}
              className="rounded accent-[var(--brand-orange)] cursor-pointer shrink-0"
            />
            <span className="text-[var(--ink-secondary)] font-medium text-xs">
              Titik UMKM ({totalUmkmCount.toLocaleString("id-ID")})
            </span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showWilayah}
              onChange={onToggleShowWilayah}
              className="rounded accent-[var(--brand-orange)] cursor-pointer shrink-0"
            />
            <span className="text-[var(--ink-secondary)] font-medium text-xs">
              Batas Administrasi
            </span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showSekolah}
              onChange={onToggleShowSekolah}
              className="rounded accent-[var(--brand-orange)] cursor-pointer shrink-0"
            />
            <span className="text-[var(--ink-secondary)] font-medium text-xs">
              Sekolah &amp; Kampus
            </span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showJalan}
              onChange={onToggleShowJalan}
              className="rounded accent-[var(--brand-orange)] cursor-pointer shrink-0"
            />
            <span className="text-[var(--ink-secondary)] font-medium text-xs">
              Jaringan Jalan
            </span>
          </label>

          <label className="flex items-center gap-2 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showPermukiman}
              onChange={onToggleShowPermukiman}
              className="rounded accent-[var(--brand-orange)] cursor-pointer shrink-0"
            />
            <span className="text-[var(--ink-secondary)] font-medium text-xs">
              Area Permukiman
            </span>
          </label>
        </div>

        {/* Garis pemisah tipis + Legenda Lengkap (2 Kolom) */}
        <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
          <span className="block text-[11px] font-bold text-[var(--ink-secondary)]">
            Legenda
          </span>

          <div className="grid grid-cols-2 gap-x-2.5 gap-y-1.5 text-[11px] text-[var(--ink-secondary)] font-medium">
            {Object.values(KATEGORI_RINTIK).map((cat) => (
              <div key={cat.id} className="flex items-center gap-1.5 min-w-0">
                <MiniCategoryPinIcon color={cat.warna} size={12} />
                <span className="truncate">{cat.nama}</span>
              </div>
            ))}

            <div className="flex items-center gap-1.5 min-w-0" title="Sekolah & Kampus">
              <MiniSchoolIcon size={15} />
              <span className="truncate">Sekolah</span>
            </div>

            <div className="flex items-center gap-1.5 min-w-0" title="Lokasi Referensi Anda">
              <MiniUserDotIcon size={15} />
              <span className="truncate">Lokasi Anda</span>
            </div>

            <div className="flex items-center gap-1.5 min-w-0" title="Batas Administrasi">
              <MiniWilayahSwatch />
              <span className="truncate">Batas Wilayah</span>
            </div>

            <div className="flex items-center gap-1.5 min-w-0" title="Jaringan Jalan">
              <MiniJalanSwatch />
              <span className="truncate">Jaringan Jalan</span>
            </div>

            <div className="flex items-center gap-1.5 min-w-0" title="Area Permukiman">
              <MiniPermukimanSwatch />
              <span className="truncate">Permukiman</span>
            </div>

            {variant === "calon-usaha" && (
              <>
                <div className="flex items-center gap-1.5 min-w-0" title="Titik Calon Lokasi Usaha">
                  <MiniCandidatePinIcon size={12} />
                  <span className="truncate">Calon Usaha</span>
                </div>
                <div className="flex items-center gap-1.5 min-w-0" title="Radius Buffer Analisis">
                  <span
                    aria-hidden="true"
                    className="w-3.5 h-3.5 rounded-full border-2 border-dashed border-[var(--brand-orange)] shrink-0"
                  />
                  <span className="truncate">Buffer Analisis</span>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Catatan Validasi */}
        <div className="pt-2 text-[10.5px] leading-snug text-[var(--ink-muted)] border-t border-[var(--border-subtle)]">
          Layer Jalan dan Permukiman tampil sesuai validasi spasial.
        </div>
      </div>
    </div>
  );
}

export default LayerPetaDrawer;
