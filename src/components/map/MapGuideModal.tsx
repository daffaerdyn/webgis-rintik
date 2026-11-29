"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Layers, X } from "lucide-react";
import {
  KATEGORI_RINTIK,
  TANGGAL_VALIDASI_DATASET,
  TOTAL_KECAMATAN_VALID,
  TOTAL_KELURAHAN_BER_UMKM,
  TOTAL_KELURAHAN_VALID,
  TOTAL_UMKM_VALID,
} from "@/lib/constants";
import {
  GUIDE_STORAGE_KEYS,
  markGuideSeen,
  shouldAutoOpenGuide,
} from "@/lib/guideVisibility";
import {
  MiniCandidatePinIcon,
  MiniCategoryPinIcon,
  MiniJalanSwatch,
  MiniPermukimanSwatch,
  MiniSchoolIcon,
  MiniUserDotIcon,
  MiniWilayahSwatch,
} from "./LayerPetaDrawer";

export { GUIDE_STORAGE_KEYS };

/**
 * Mengelola visibilitas modal panduan:
 * - Muncul otomatis saat pertama kali membuka peta dalam sesi web ini
 * - Muncul ulang bila pengguna melakukan hard reload (Ctrl+Shift+R)
 * - Tidak muncul lagi setelah kembali (Back) + membuka peta lagi maupun refresh biasa (F5 / Ctrl+R)
 * - Selalu dapat dibuka ulang secara manual lewat tombol ?.
 */
export function useMapGuideState(storageKey: string) {
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(() =>
    shouldAutoOpenGuide(storageKey)
  );

  // Jika pengguna refresh biasa (F5 / Ctrl+R) atau menekan Back browser saat modal masih terbuka,
  // pastikan modal tercatat sudah tampil agar tidak muncul ulang kecuali lewat Ctrl+Shift+R.
  useEffect(() => {
    if (!isGuideOpen) return;
    const handleLeaveOrReload = () => {
      markGuideSeen(storageKey);
    };
    window.addEventListener("pagehide", handleLeaveOrReload);
    window.addEventListener("beforeunload", handleLeaveOrReload);
    window.addEventListener("popstate", handleLeaveOrReload);
    return () => {
      window.removeEventListener("pagehide", handleLeaveOrReload);
      window.removeEventListener("beforeunload", handleLeaveOrReload);
      window.removeEventListener("popstate", handleLeaveOrReload);
    };
  }, [isGuideOpen, storageKey]);

  const closeGuide = useCallback(() => {
    markGuideSeen(storageKey);
    setIsGuideOpen(false);
  }, [storageKey]);

  const toggleGuide = useCallback(() => {
    setIsGuideOpen((prev) => {
      if (prev) markGuideSeen(storageKey);
      return !prev;
    });
  }, [storageKey]);

  return { isGuideOpen, closeGuide, toggleGuide };
}

export interface MapGuideModalProps {
  isOpen: boolean;
  variant: "pengunjung" | "calon-usaha";
  onClose: () => void;
  onOpenLayers?: () => void;
}

interface GuideStep {
  title: string;
  description: string;
}

const GUIDE_STEPS: Record<"pengunjung" | "calon-usaha", GuideStep[]> = {
  pengunjung: [
    {
      title: "Cari atau filter UMKM",
      description:
        "Gunakan kolom pencarian, Filter (kategori, wilayah, harga, rating), dan Radius di kiri atas.",
    },
    {
      title: "Klik pin untuk detail & rute",
      description:
        "Pilih pin di peta atau kartu di panel kiri untuk melihat detail UMKM serta rute Motor, Mobil, atau Jalan kaki.",
    },
    {
      title: "Cek statistik & legenda peta",
      description:
        "Tekan Statistik di kanan atas untuk ringkasan sebaran, dan tombol Layer di kanan bawah untuk layer serta Legenda Peta.",
    },
  ],
  "calon-usaha": [
    {
      title: "Pilih kategori usaha",
      description:
        "Tekan tombol Pilih Kategori di kiri atas untuk menentukan jenis usaha yang ingin diriset.",
    },
    {
      title: "Tentukan titik calon lokasi",
      description:
        "Klik langsung lokasi di dalam Kota Bogor pada peta atau cari nama area/jalan (pin oranye dapat digeser).",
    },
    {
      title: "Atur buffer & baca hasil",
      description:
        "Atur radius 250 m hingga 5 KM untuk melihat UMKM sejenis, jarak jalan & sekolah terdekat, serta buka Layer untuk Legenda Peta.",
    },
  ],
};

/**
 * Modal panduan ringkas penggunaan WebGIS RINTIK yang menyesuaikan konteks halaman
 * (Eksplorasi Pengunjung vs Riset Lokasi Calon Usaha).
 */
export function MapGuideModal({
  isOpen,
  variant,
  onClose,
  onOpenLayers,
}: MapGuideModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const steps = GUIDE_STEPS[variant];
  const modalTitle =
    variant === "pengunjung"
      ? "Panduan Peta Eksplorasi UMKM"
      : "Panduan Peta Riset Lokasi Usaha";

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rintik-guide-modal-title"
    >
      {/* Backdrop */}
      <div
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 bg-black/45"
      />

      {/* Dialog Card */}
      <div className="relative z-10 w-full max-w-[430px] max-h-[86dvh] bg-[var(--bg-surface-white)] rounded-2xl shadow-lg border border-[var(--border-subtle)] flex flex-col overflow-hidden animate-dropdown-in">
        {/* Header */}
        <div className="px-4 py-3 bg-[var(--color-bg)] border-b border-[var(--border-cream)] flex items-center justify-between gap-2 shrink-0">
          <h2
            id="rintik-guide-modal-title"
            className="text-sm font-extrabold text-[var(--ink-primary)] leading-tight truncate min-w-0"
          >
            {modalTitle}
          </h2>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[var(--border-cream)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer transition-colors shrink-0"
            title="Tutup Panduan"
            aria-label="Tutup Panduan"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain rintik-scroll p-4 space-y-4 text-xs">
          {/* Identitas Aplikasi */}
          <div className="pl-3 border-l-3 border-[var(--brand-red)] space-y-1">
            <span className="block text-[11px] font-bold text-[var(--brand-red)]">
              Tentang Aplikasi
            </span>
            <p className="text-[12.5px] font-semibold text-[var(--ink-primary)] leading-relaxed">
              RINTIK adalah peta interaktif untuk menjelajahi{" "}
              {TOTAL_UMKM_VALID.toLocaleString("id-ID")} UMKM Kota Bogor dan
              menganalisis potensi lokasi usaha.
            </p>
            <p className="text-[11px] text-[var(--ink-muted)] leading-snug">
              Mencakup {TOTAL_KECAMATAN_VALID} kecamatan, {TOTAL_KELURAHAN_BER_UMKM} dari{" "}
              {TOTAL_KELURAHAN_VALID} kelurahan, dan 5 kategori usaha (data{" "}
              {TANGGAL_VALIDASI_DATASET}).
            </p>
          </div>

          {/* Panduan Penggunaan 3 Langkah */}
          <div className="space-y-2.5 pt-3 border-t border-[var(--border-subtle)]">
            <span className="block text-[11.5px] font-bold text-[var(--ink-primary)]">
              Panduan Penggunaan
            </span>

            <ol className="space-y-2.5">
              {steps.map((step, idx) => (
                <li key={step.title} className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-[var(--brand-red)] text-[var(--ink-on-dark)] text-[11px] font-extrabold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                    {idx + 1}
                  </span>
                  <div className="min-w-0 space-y-0.5">
                    <span className="block text-xs font-bold text-[var(--ink-primary)] leading-snug">
                      {step.title}
                    </span>
                    <p className="text-[11.5px] text-[var(--ink-secondary)] leading-relaxed">
                      {step.description}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Ringkasan Legenda Simbol */}
          <div className="space-y-2 pt-3 border-t border-[var(--border-subtle)]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11.5px] font-bold text-[var(--ink-primary)]">
                Simbol Utama di Peta
              </span>
              {onOpenLayers && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenLayers();
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--brand-orange)] hover:underline cursor-pointer rounded focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Layers className="w-3 h-3" />
                  <span>Buka Layer &amp; Legenda</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px] text-[var(--ink-secondary)] font-medium">
              {Object.values(KATEGORI_RINTIK).map((cat) => (
                <div key={cat.id} className="flex items-center gap-1.5 min-w-0">
                  <MiniCategoryPinIcon color={cat.warna} size={12} />
                  <span className="truncate">{cat.nama}</span>
                </div>
              ))}
              <div className="flex items-center gap-1.5 min-w-0">
                <MiniSchoolIcon size={15} />
                <span className="truncate">Sekolah &amp; Kampus</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <MiniUserDotIcon size={15} />
                <span className="truncate">Lokasi Anda</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <MiniWilayahSwatch />
                <span className="truncate">Batas Administrasi</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <MiniJalanSwatch />
                <span className="truncate">Jaringan Jalan</span>
              </div>
              <div className="flex items-center gap-1.5 min-w-0">
                <MiniPermukimanSwatch />
                <span className="truncate">Area Permukiman</span>
              </div>
              {variant === "calon-usaha" && (
                <div className="flex items-center gap-1.5 min-w-0">
                  <MiniCandidatePinIcon size={12} />
                  <span className="truncate">Titik Calon Usaha</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:pb-3 bg-[var(--color-bg)] border-t border-[var(--border-cream)] flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-[var(--ink-muted)] leading-snug">
            Buka kembali kapan saja melalui tombol <strong className="text-[var(--ink-primary)]">?</strong> di kanan atas.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-full bg-[var(--brand-orange)] hover:bg-[var(--brand-orange-hover)] text-[var(--ink-on-dark)] text-xs font-bold transition-colors cursor-pointer active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] shrink-0"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}

export default MapGuideModal;
