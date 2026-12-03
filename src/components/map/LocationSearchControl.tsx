"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { GraduationCap, MapPin, Navigation, Search, X } from "lucide-react";
import {
  searchLocations,
  type LocationSearchEntry,
  type LocationSearchType,
} from "@/lib/locationSearch";

export interface LocationSearchControlProps {
  entries: LocationSearchEntry[];
  compact?: boolean;
  onSelectLocation: (entry: LocationSearchEntry) => void;
}

const TYPE_BADGE: Record<LocationSearchType, { label: string; bgVar: string; textVar: string }> = {
  kecamatan: {
    label: "Kecamatan",
    bgVar: "var(--brand-red)",
    textVar: "var(--ink-on-dark)",
  },
  kelurahan: {
    label: "Kelurahan",
    bgVar: "var(--brand-orange)",
    textVar: "var(--ink-on-dark)",
  },
  jalan: {
    label: "Jalan",
    bgVar: "var(--color-bg)",
    textVar: "var(--ink-primary)",
  },
  sekolah: {
    label: "Sekolah",
    bgVar: "var(--map-school-green)",
    textVar: "var(--ink-on-dark)",
  },
};

function EntryIcon({ type }: { type: LocationSearchType }) {
  if (type === "sekolah") {
    return <GraduationCap className="w-3.5 h-3.5 text-[var(--map-school-green)] shrink-0" />;
  }
  if (type === "jalan") {
    return <Navigation className="w-3.5 h-3.5 text-[var(--ink-secondary)] shrink-0" />;
  }
  return <MapPin className="w-3.5 h-3.5 text-[var(--brand-red)] shrink-0" />;
}

/**
 * Pencarian lokasi lokal Kota Bogor (Kecamatan, Kelurahan, Ruas Jalan, Sekolah/Kampus)
 * untuk membantu calon pelaku usaha menaruh titik kandidat tanpa harus membaca peta secara manual.
 */
export function LocationSearchControl({
  entries,
  compact = false,
  onSelectLocation,
}: LocationSearchControlProps) {
  const [query, setQuery] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const results = useMemo(() => searchLocations(entries, query, 8), [entries, query]);

  useEffect(() => {
    if (!isOpen) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("pointerdown", handlePointerDown, true);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown, true);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (compact && isOpen) {
      inputRef.current?.focus();
    }
  }, [compact, isOpen]);

  const handleSelect = (entry: LocationSearchEntry) => {
    setQuery(entry.label);
    setIsOpen(false);
    onSelectLocation(entry);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen) {
      if (e.key === "ArrowDown" || e.key === "Enter") {
        setIsOpen(true);
      }
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (results.length > 0 ? (prev + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        results.length > 0 ? (prev - 1 + results.length) % results.length : 0
      );
    } else if (e.key === "Enter") {
      if (results[activeIndex]) {
        e.preventDefault();
        handleSelect(results[activeIndex]);
      }
    }
  };

  const resultsList = (
    <div className="max-h-[52dvh] sm:max-h-[280px] overflow-y-auto overscroll-y-contain rintik-scroll divide-y divide-[var(--border-subtle)]">
      <div className="px-3 py-1.5 bg-[var(--color-bg)] text-[10.5px] font-bold text-[var(--ink-muted)]">
        {query.trim()
          ? results.length > 0
            ? `Hasil lokasi (${results.length})`
            : "Area tidak ditemukan di Kota Bogor"
          : "Pintasan cepat Kecamatan Kota Bogor"}
      </div>

      {results.length === 0 ? (
        <div className="px-3 py-3 text-[11.5px] text-[var(--ink-muted)]">
          Coba nama kelurahan, jalan, atau sekolah di Kota Bogor (mis. Pajajaran, Bantarjati, Tajur).
        </div>
      ) : (
        results.map((entry, idx) => {
          const badge = TYPE_BADGE[entry.type];
          const isHighlighted = idx === activeIndex;
          return (
            <button
              key={entry.id}
              type="button"
              onClick={() => handleSelect(entry)}
              onMouseEnter={() => setActiveIndex(idx)}
              className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
                isHighlighted
                  ? "bg-[var(--color-bg)]"
                  : "bg-[var(--bg-surface-white)] hover:bg-[var(--color-bg)]"
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <EntryIcon type={entry.type} />
                <div className="min-w-0">
                  <span className="block text-xs font-bold text-[var(--ink-primary)] truncate leading-snug">
                    {entry.label}
                  </span>
                  <span className="block text-[10.5px] text-[var(--ink-muted)] truncate">
                    {entry.sublabel}
                  </span>
                </div>
              </div>

              <span
                style={{
                  backgroundColor: badge.bgVar,
                  color: badge.textVar,
                }}
                className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 border border-[var(--border-subtle)]"
              >
                {badge.label}
              </span>
            </button>
          );
        })
      )}
    </div>
  );

  if (compact) {
    return (
      <div ref={containerRef} className="relative shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveIndex(0);
            setIsOpen((prev) => !prev);
          }}
          aria-label="Cari area, kelurahan, atau jalan di Kota Bogor"
          aria-expanded={isOpen}
          title="Cari lokasi usaha berdasarkan kelurahan, jalan, atau sekolah"
          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-xs font-semibold shadow-md border transition-colors whitespace-nowrap active:scale-[0.98] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer ${
            isOpen
              ? "bg-[var(--bg-surface-white)] text-[var(--brand-orange)] border-[var(--brand-orange)] ring-2 ring-[var(--brand-orange)]/20"
              : "bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border-[var(--border-subtle)] hover:bg-[var(--color-bg)]"
          }`}
        >
          <Search className="w-3.5 h-3.5 text-[var(--brand-orange)] shrink-0" />
          <span>
            Cari<span className="lg:hidden xl:inline"> lokasi</span>
          </span>
        </button>

        {isOpen && (
          <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto top-[92px] sm:top-full sm:left-0 sm:mt-1.5 bg-[var(--bg-surface-white)] rounded-2xl shadow-lg border border-[var(--border-subtle)] sm:w-[310px] overflow-hidden z-50 animate-dropdown-in">
            <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5 bg-[var(--color-bg)]">
              <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder="Cari kelurahan, jalan, sekolah..."
                aria-label="Cari kelurahan, jalan, atau sekolah di Kota Bogor"
                className="w-full text-xs bg-transparent outline-none focus:outline-none focus-visible:outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] min-w-0"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveIndex(0);
                    inputRef.current?.focus();
                  }}
                  className="p-0.5 rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)] cursor-pointer focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] shrink-0"
                  title="Hapus kata kunci"
                  aria-label="Hapus kata kunci pencarian lokasi"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {resultsList}
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative flex-1 sm:flex-initial min-w-0">
      <div
        className={`flex items-center bg-[var(--bg-surface-white)] rounded-full px-3 py-1 sm:py-1.5 shadow-md border gap-1.5 w-full sm:w-[225px] md:w-[245px] min-w-0 transition-colors ${
          isOpen ? "border-[var(--brand-orange)]" : "border-[var(--border-subtle)]"
        }`}
      >
        <input
          ref={inputRef}
          type="text"
          value={query}
          onFocus={() => {
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setActiveIndex(0);
            setIsOpen(true);
          }}
          onKeyDown={handleInputKeyDown}
          placeholder="Cari kelurahan, jalan, sekolah..."
          aria-label="Cari kelurahan, jalan, atau sekolah di Kota Bogor"
          className="w-full text-xs sm:text-[13px] bg-transparent outline-none focus:outline-none focus-visible:outline-none text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] min-w-0 truncate"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setActiveIndex(0);
              setIsOpen(true);
              inputRef.current?.focus();
            }}
            className="text-[var(--ink-muted)] hover:text-[var(--ink-primary)] p-0.5 rounded-full focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer shrink-0"
            title="Hapus kata kunci"
            aria-label="Hapus kata kunci pencarian lokasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <Search className="w-3.5 h-3.5 text-[var(--ink-muted)] shrink-0" />
      </div>

      {isOpen && (
        <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto top-[92px] sm:top-full sm:left-0 sm:mt-1.5 bg-[var(--bg-surface-white)] rounded-2xl shadow-lg border border-[var(--border-subtle)] sm:w-[310px] overflow-hidden z-50 animate-dropdown-in">
          {resultsList}
        </div>
      )}
    </div>
  );
}

export default LocationSearchControl;
