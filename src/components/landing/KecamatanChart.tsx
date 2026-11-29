"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { ArrowUpRight, RotateCcw } from "lucide-react";
import { useSafeReducedMotion } from "./useSafeReducedMotion";
import { saveLandingReturnPosition } from "./scrollNavigation";
import { TOTAL_UMKM_VALID } from "@/lib/constants";

interface DistrictStat {
  name: string;
  count: number;
  percentage: number;
  colorVar: string;
  rank: number;
  highlight: string;
}

const DISTRICT_DATA: DistrictStat[] = [
  {
    name: "Bogor Barat",
    count: 342,
    percentage: 28,
    colorVar: "var(--brand-red)",
    rank: 1,
    highlight: "Kuliner 272 · Fashion 25 · Kerajinan 23 (15 kelurahan)",
  },
  {
    name: "Tanah Sareal",
    count: 255,
    percentage: 21,
    colorVar: "var(--cat-kuliner)",
    rank: 2,
    highlight: "Kuliner 204 · Fashion 19 · Jasa 16 (11 kelurahan)",
  },
  {
    name: "Bogor Utara",
    count: 244,
    percentage: 20,
    colorVar: "var(--cat-kuliner)",
    rank: 3,
    highlight: "Kuliner 198 · Fashion 20 · Kerajinan 12 (8 kelurahan)",
  },
  {
    name: "Bogor Selatan",
    count: 180,
    percentage: 15,
    colorVar: "var(--cat-kuliner)",
    rank: 4,
    highlight: "Kuliner 132 · Fashion 19 · Kerajinan 14 (16 kelurahan)",
  },
  {
    name: "Bogor Tengah",
    count: 116,
    percentage: 9,
    colorVar: "var(--cat-kuliner)",
    rank: 5,
    highlight: "Kuliner 97 · Jasa 7 · Fashion 5 (9 kelurahan)",
  },
  {
    name: "Bogor Timur",
    count: 88,
    percentage: 7,
    colorVar: "var(--cat-kuliner)",
    rank: 6,
    highlight: "Kuliner 68 · Fashion 11 · Kerajinan 5 (6 kelurahan)",
  },
];

// Dataset final 1.225 UMKM (PRD 10.1a)
const TOTAL_UMKM = TOTAL_UMKM_VALID;
const MAX_DISTRICT_COUNT = 342;
const TOP_PERCENT = 28;

function formatCountId(value: number): string {
  return value >= 1000 ? value.toLocaleString("id-ID") : String(value);
}

export function KecamatanChart() {
  const sectionRef = useRef<HTMLElement>(null);
  const rafIdRef = useRef<number>(0);
  const stat1Ref = useRef<HTMLSpanElement>(null);
  const stat2Ref = useRef<HTMLSpanElement>(null);
  const districtCountRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const prefersReducedMotion = useSafeReducedMotion();

  const [isInView, setIsInView] = useState(false);
  const [animationKey, setAnimationKey] = useState(0);
  const [activeDistrict, setActiveDistrict] = useState<string | null>(null);

  // Single consolidated requestAnimationFrame loop mutating DOM textContent directly
  // (0 React re-renders during count-up instead of 8 parallel rAF setState loops)
  const playAnimation = useCallback(() => {
    if (rafIdRef.current) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = 0;
    }

    setIsInView(true);

    if (prefersReducedMotion) {
      if (stat1Ref.current) stat1Ref.current.textContent = `${TOP_PERCENT}%`;
      if (stat2Ref.current) stat2Ref.current.textContent = formatCountId(TOTAL_UMKM);
      DISTRICT_DATA.forEach((d, i) => {
        const el = districtCountRefs.current[i];
        if (el) el.textContent = formatCountId(d.count);
      });
      return;
    }

    const targets = [
      { el: stat1Ref.current, to: TOP_PERCENT, duration: 1350, delay: 140, suffix: "%" },
      { el: stat2Ref.current, to: TOTAL_UMKM, duration: 1600, delay: 200, suffix: "" },
      ...DISTRICT_DATA.map((d, i) => ({
        el: districtCountRefs.current[i],
        to: d.count,
        duration: 1150,
        delay: 180 + i * 70,
        suffix: "",
      })),
    ];

    const lastValues = new Array<number>(targets.length).fill(-1);
    const startTime = performance.now();

    // Reset visible counters cleanly to 0 before the first frame advances
    targets.forEach((t, idx) => {
      if (t.el) {
        t.el.textContent = `0${t.suffix}`;
        lastValues[idx] = 0;
      }
    });

    const tick = (now: number) => {
      const elapsedTotal = now - startTime;
      let anyActive = false;

      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        const elapsed = elapsedTotal - t.delay;
        if (elapsed < 0) {
          anyActive = true;
          continue;
        }

        const progress = Math.min(elapsed / t.duration, 1);
        if (progress < 1) anyActive = true;

        const ease = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
        const current = progress === 1 ? t.to : Math.round(t.to * ease);

        if (current !== lastValues[i]) {
          lastValues[i] = current;
          if (t.el) {
            t.el.textContent = `${formatCountId(current)}${t.suffix}`;
          }
        }
      }

      if (anyActive) {
        rafIdRef.current = window.requestAnimationFrame(tick);
      } else {
        rafIdRef.current = 0;
      }
    };

    rafIdRef.current = window.requestAnimationFrame(tick);
  }, [prefersReducedMotion]);

  // Pure native IntersectionObserver (zero scroll listeners, zero getBoundingClientRect on scroll)
  useEffect(() => {
    const el = sectionRef.current;
    if (typeof window === "undefined" || !el) return;

    let hasTriggered = false;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            if (!hasTriggered) {
              hasTriggered = true;
              playAnimation();
            }
          } else if (entry.boundingClientRect.top > window.innerHeight) {
            // Reset trigger only when user scrolls back completely above the section
            hasTriggered = false;
          }
        }
      },
      { threshold: 0.15 }
    );

    observer.observe(el);

    return () => {
      observer.disconnect();
      if (rafIdRef.current) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = 0;
      }
    };
  }, [playAnimation]);

  const handleReplay = () => {
    setAnimationKey((prev) => prev + 1);
    playAnimation();
  };

  const handleToggleDistrict = (name: string) => {
    setActiveDistrict((prev) => (prev === name ? null : name));
  };

  return (
    <section
      ref={sectionRef}
      id="statistik"
      className="relative w-full bg-transparent scroll-mt-16 py-12 sm:py-14 md:py-16 px-5 sm:px-7 md:px-10 lg:px-14 xl:px-16 overflow-x-clip select-none"
    >
      <div className="relative z-10 w-full max-w-[1200px] mx-auto grid grid-cols-1 lg:grid-cols-12 gap-7 md:gap-8 xl:gap-12 items-center">
        {/* ============================================================== */}
        {/* Left Column: Heading & Key Animated Metrics (1 viewport observer) */}
        {/* ============================================================== */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.15 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.55, ease: [0.16, 1, 0.3, 1] }
          }
          className="lg:col-span-5 text-left min-w-0 max-w-3xl lg:max-w-none mx-auto lg:mx-0 w-full"
        >
          {/* Heading */}
          <h2
            data-collide="true"
            className="text-[1.4rem] sm:text-2xl md:text-[1.75rem] lg:text-[1.875rem] font-extrabold text-secondary leading-[1.2] tracking-tight mb-2.5 sm:mb-3 break-words min-w-0"
          >
            1.225 UMKM Tersebar di 6 Kecamatan
          </h2>

          {/* Description */}
          <p className="text-stone-700 text-sm sm:text-[15px] leading-[1.6] text-left mb-5 sm:mb-6 max-w-lg">
            Setiap titik di peta RINTIK berasal dari dataset yang sama. Bogor
            Barat memiliki UMKM terbanyak dalam dataset (342 UMKM), sedangkan
            Bogor Timur paling sedikit (88 UMKM). Angka ini menggambarkan
            cakupan dataset, bukan seluruh UMKM yang ada di Kota Bogor.
          </p>

          {/* 3 Metric Cards: 2+1 balanced Bento on mobile (< 640px) -> 3 equal columns on sm+ */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5 mb-3.5 sm:mb-4 max-w-lg lg:max-w-none w-full">
            {/* Stat 1: 0 -> 28% */}
            <div
              data-collide="true"
              className="bg-secondary text-white px-3 py-3 sm:p-3.5 rounded-xl text-center shadow-xs flex flex-col justify-between min-h-[88px] sm:min-h-[96px] min-w-0"
            >
              <div className="flex-1 flex items-center justify-center text-2xl sm:text-[1.625rem] font-black text-white tracking-tight leading-none">
                <span ref={stat1Ref} className="tabular-nums">
                  {TOP_PERCENT}%
                </span>
              </div>
              <div className="text-[11px] text-white/92 leading-snug mt-1.5">
                Porsi Terbesar (Bogor Barat)
              </div>
            </div>

            {/* Stat 2: 0 -> 1.225 */}
            <div
              data-collide="true"
              className="bg-secondary text-white px-3 py-3 sm:p-3.5 rounded-xl text-center shadow-xs flex flex-col justify-between min-h-[88px] sm:min-h-[96px] min-w-0"
            >
              <div className="flex-1 flex items-center justify-center text-2xl sm:text-[1.625rem] font-black text-white tracking-tight leading-none">
                <span ref={stat2Ref} className="tabular-nums">
                  {formatCountId(TOTAL_UMKM)}
                </span>
              </div>
              <div className="text-[11px] text-white/92 leading-snug mt-1.5">
                Total UMKM dalam Dataset
              </div>
            </div>

            {/* Stat 3: 23 Sep 2026 */}
            <div
              data-collide="true"
              className="col-span-2 sm:col-span-1 bg-secondary text-white px-3.5 py-2.5 sm:p-3.5 rounded-xl shadow-xs flex flex-row-reverse sm:flex-col items-center justify-between gap-2.5 sm:gap-0 sm:text-center min-h-[50px] sm:min-h-[96px] min-w-0"
            >
              <div className="sm:flex-1 flex items-center justify-center text-sm sm:text-base xl:text-[17px] font-black text-white tracking-tight whitespace-nowrap tabular-nums">
                <span>23 Sep 2026</span>
              </div>
              <div className="text-[11px] text-white/92 leading-snug sm:mt-1.5 text-left sm:text-center">
                Pembaruan Data Terakhir
              </div>
            </div>
          </div>

          {/* Footnote */}
          <p className="text-[11px] sm:text-xs text-stone-600 leading-relaxed">
            Sumber: OpenStreetMap, Portal SOLUSI Kota Bogor, Google Maps, verifikasi wilayah Kota Bogor.
          </p>
        </motion.div>

        {/* ============================================================== */}
        {/* Right Column: Solid Crisp White Progress Bars Card (zero blur) */}
        {/* ============================================================== */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.12 }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { duration: 0.55, delay: 0.08, ease: [0.16, 1, 0.3, 1] }
          }
          className="lg:col-span-7 min-w-0 w-full max-w-3xl lg:max-w-none mx-auto lg:mx-0 bg-surface-white/95 rounded-2xl sm:rounded-3xl p-4 sm:p-6 md:p-7 shadow-chart-card border border-border-cream"
        >
          {/* Header row inside card with replay button & non-wrapping badge */}
          <div className="flex items-start sm:items-center justify-between gap-3 mb-1">
            <h3 className="text-base sm:text-lg md:text-xl font-bold text-stone-900 leading-snug min-w-0">
              Jumlah UMKM per Kecamatan
            </h3>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleReplay}
                aria-label="Putar ulang animasi grafik"
                title="Putar ulang animasi grafik"
                className="inline-flex items-center justify-center gap-1 min-h-[40px] min-w-[40px] sm:min-h-[32px] sm:min-w-0 px-2 py-1 rounded-lg text-[11px] font-semibold text-stone-700 hover:text-secondary hover:bg-bg-cream/60 active:scale-95 transition-[color,background-color,transform] cursor-pointer focus-visible:outline-2 focus-visible:outline-focus-ring"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Ulang</span>
              </button>
              <span className="inline-flex items-center text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-bg-cream/70 border border-border-cream text-stone-700 whitespace-nowrap shrink-0">
                6 Kecamatan
              </span>
            </div>
          </div>

          <p className="text-xs sm:text-[13px] text-stone-600 mb-4 sm:mb-5">
            Total 1.225 UMKM, diurutkan dari terbanyak. Ketuk kecamatan untuk
            detail.
          </p>

          {/* District Progress Bars List */}
          <div className="space-y-2 sm:space-y-2.5">
            {DISTRICT_DATA.map((district, index) => {
              const widthPct = Number(
                ((district.count / MAX_DISTRICT_COUNT) * 100).toFixed(2)
              );
              const isSelected = activeDistrict === district.name;

              return (
                <div key={district.name} className="min-w-0">
                  <button
                    type="button"
                    onClick={() => handleToggleDistrict(district.name)}
                    aria-expanded={isSelected}
                    className={`group w-full text-left flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3.5 px-2.5 py-1.5 -mx-2.5 rounded-xl min-h-[40px] sm:min-h-[36px] transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-focus-ring ${
                      isSelected ? "bg-bg-cream/65" : "hover:bg-bg-cream/40"
                    }`}
                  >
                    {/* Top row on mobile (Name left, Count & % right); split into columns via sm:contents on sm+ */}
                    <div className="flex items-baseline justify-between gap-2 w-full sm:contents">
                      {/* District Name */}
                      <span className="sm:w-26 md:w-28 sm:shrink-0 sm:order-1 text-[13px] font-bold text-stone-900 group-hover:text-secondary transition-colors">
                        {district.name}
                      </span>

                      {/* Count & Percentage */}
                      <div className="flex items-baseline gap-2 sm:gap-2.5 shrink-0 sm:order-3">
                        <span
                          ref={(el) => {
                            districtCountRefs.current[index] = el;
                          }}
                          className="font-extrabold text-[13px] text-stone-900 tabular-nums min-w-[2.4rem] sm:w-10 text-right"
                        >
                          {formatCountId(district.count)}
                        </span>
                        <span className="text-xs font-semibold text-stone-600 tabular-nums w-8 sm:w-9 text-right">
                          {district.percentage}%
                        </span>
                      </div>
                    </div>

                    {/* Full-width Progress Bar Track (GPU-composited scaleX, zero width layout thrashing) */}
                    <div className="w-full sm:flex-1 sm:order-2 h-2.5 sm:h-4 bg-track-cream rounded-full overflow-hidden relative">
                      <motion.div
                        key={`${district.name}-${animationKey}`}
                        className="h-full rounded-full"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: district.colorVar,
                          transformOrigin: "left center",
                        }}
                        initial={{ scaleX: 0 }}
                        animate={
                          isInView || prefersReducedMotion
                            ? { scaleX: 1 }
                            : { scaleX: 0 }
                        }
                        transition={{
                          duration: prefersReducedMotion ? 0 : 1.05,
                          delay: prefersReducedMotion ? 0 : 0.16 + index * 0.07,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                      />
                    </div>
                  </button>

                  {/* Touch & Keyboard Accessible Inline Detail Insight */}
                  <AnimatePresence initial={false}>
                    {isSelected && (
                      <motion.div
                        initial={prefersReducedMotion ? false : { opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={prefersReducedMotion ? undefined : { opacity: 0, y: -4 }}
                        transition={{ duration: 0.18, ease: "easeOut" }}
                        className="mt-1 mb-1 px-3 py-1.5 rounded-lg bg-bg-cream/60 border border-border-cream text-[11.5px] text-stone-700 flex items-start gap-2 leading-snug"
                      >
                        <span className="font-extrabold text-secondary shrink-0 tabular-nums">
                          #{district.rank}
                        </span>
                        <span>{district.highlight}</span>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>

          {/* Footer inside card */}
          <div className="mt-4 sm:mt-5 pt-3.5 sm:pt-4 border-t border-stone-900/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 sm:gap-4 text-[11.5px] sm:text-xs text-stone-600">
            <span className="leading-relaxed">
              Angka dihitung dari dataset yang sama dengan Peta Pengunjung dan
              Analisis Calon UMKM.
            </span>
            <Link
              href="/map/pengunjung?from=statistik"
              onClick={() => saveLandingReturnPosition("statistik")}
              className="group inline-flex items-center gap-1 min-h-[40px] sm:min-h-0 py-1 font-bold text-secondary hover:text-brand-red-dark shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-focus-ring rounded"
            >
              <span>Buka Peta</span>
              <ArrowUpRight className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transition-none" />
            </Link>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
