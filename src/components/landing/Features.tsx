"use client";

import Image from "next/image";
import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import { Icon, addIcon } from "@iconify/react";
import { useSafeReducedMotion } from "./useSafeReducedMotion";
import { saveLandingReturnPosition } from "./scrollNavigation";

// Pre-register official Iconify icons to ensure 100% offline and instantaneous rendering
addIcon("lucide:map", {
  width: 24,
  height: 24,
  body: `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0zm.894.211v15M9 3.236v15"/>`,
});

addIcon("tabler:target-arrow", {
  width: 24,
  height: 24,
  body: `<g fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"><path d="M11 12a1 1 0 1 0 2 0a1 1 0 1 0-2 0"/><path d="M12 7a5 5 0 1 0 5 5"/><path d="M13 3.055A9 9 0 1 0 20.941 11"/><path d="M15 6v3h3l3-3h-3V3zm0 3l-3 3"/></g>`,
});

addIcon("lucide:arrow-right", {
  width: 24,
  height: 24,
  body: `<path fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 12h14m-7-7l7 7l-7 7"/>`,
});

interface FeatureCard {
  title: string;
  subtitle: string[];
  image: string;
  alt: string;
}

const JELAJAHI_CARDS: FeatureCard[] = [
  {
    title: "Cari UMKM Terdekat",
    subtitle: ["Cari UMKM", "Terdekat"],
    image: "/img/umkm/umkm-warkop.jpg",
    alt: "Cari UMKM Terdekat di Kota Bogor",
  },
  {
    title: "Filter Terpadu",
    subtitle: ["Filter", "Terpadu"],
    image: "/img/filter.png",
    alt: "Filter Terpadu Kategori dan Wilayah UMKM",
  },
  {
    title: "Panduan Rute",
    subtitle: ["Panduan", "Rute"],
    image: "/img/mark-location.jpg",
    alt: "Panduan Rute Navigasi ke Lokasi UMKM",
  },
];

const RISET_CARDS: FeatureCard[] = [
  {
    title: "Potensi Pasar Sekitar",
    subtitle: ["Potensi Pasar", "Sekitar"],
    image: "/img/Pemukiman.jpg",
    alt: "Analisis Potensi Pasar dan Permukiman Sekitar",
  },
  {
    title: "Aksesibilitas & Mobilitas",
    subtitle: ["Aksesibilitas &", "Mobilitas"],
    image: "/img/stasiun.jpg",
    alt: "Analisis Aksesibilitas Jalan dan Transportasi Publik",
  },
  {
    title: "Analisis UMKM Sejenis",
    subtitle: ["Analisis", "UMKM Sejenis"],
    image: "/img/competitor.jpg",
    alt: "Analisis Sebaran UMKM Sejenis di Sekitar Titik Kandidat",
  },
];

const COLUMN_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.5,
      ease: [0.16, 1, 0.3, 1],
      staggerChildren: 0.06,
      delayChildren: 0.06,
    },
  },
};

const REDUCED_COLUMN_VARIANTS: Variants = {
  hidden: { opacity: 1, y: 0 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0 },
  },
};

const CARD_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.42,
      ease: [0.16, 1, 0.3, 1],
    },
  },
};

const REDUCED_CARD_VARIANTS: Variants = {
  hidden: { opacity: 1, y: 0 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0 },
  },
};

export function Features() {
  const prefersReducedMotion = useSafeReducedMotion();

  return (
    <section
      id="fungsi"
      className="relative w-full bg-transparent scroll-mt-16 py-12 sm:py-14 md:py-16 lg:py-20 px-5 sm:px-7 md:px-10 lg:px-14 xl:px-16 overflow-x-clip select-none"
    >
      {/* Unified Centered Container: 1 col mobile -> 2 equal cols tablet -> 3 cols desktop with center map */}
      <div className="relative z-10 w-full max-w-[1200px] mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-stretch lg:items-center gap-8 md:gap-8 xl:gap-10">
        {/* ================================================================ */}
        {/* LEFT COLUMN: JELAJAHI UMKM LOKAL (1 viewport observer + stagger) */}
        {/* ================================================================ */}
        <motion.div
          variants={prefersReducedMotion ? REDUCED_COLUMN_VARIANTS : COLUMN_VARIANTS}
          initial="hidden"
          animate={prefersReducedMotion ? "visible" : undefined}
          whileInView="visible"
          viewport={{ once: true, amount: 0.12 }}
          className="w-full min-w-0 flex flex-col items-start text-left max-w-[480px] md:max-w-none mx-auto md:mx-0"
        >
          {/* Heading */}
          <h2
            data-collide="true"
            className="text-[1.35rem] sm:text-2xl lg:text-[22px] xl:text-[25px] font-black text-secondary tracking-tight leading-[1.18] mb-2 sm:mb-2.5 break-words min-w-0"
          >
            JELAJAHI UMKM LOKAL
          </h2>

          {/* Pill Badge */}
          <span
            data-collide="true"
            className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-amber-badge-bg text-amber-badge-ink text-[11px] sm:text-xs font-extrabold shadow-xs mb-3"
          >
            Eksplorasi Publik
          </span>

          {/* Subtitle / Description */}
          <p className="text-sm sm:text-[15px] leading-[1.58] font-medium text-amber-body-ink max-w-[380px] md:min-h-[3.2em] mb-4 sm:mb-5 lg:mb-6">
            Temukan produk dan jasa industri kreatif di Kota Bogor
            dengan panduan peta interaktif.
          </p>

          {/* 3 Horizontal Feature Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 lg:gap-3 w-full max-w-[390px] mb-5 sm:mb-6">
            {JELAJAHI_CARDS.map((card) => (
              <motion.div
                key={card.title}
                variants={prefersReducedMotion ? REDUCED_CARD_VARIANTS : CARD_VARIANTS}
                className="min-w-0"
              >
                <div
                  data-collide="true"
                  className="group relative aspect-[1/1.08] sm:aspect-[1/1.05] w-full rounded-xl sm:rounded-2xl overflow-hidden bg-stone-900 shadow-feature-card ring-1 ring-amber-900/15"
                >
                  <Image
                    src={card.image}
                    alt={card.alt}
                    fill
                    sizes="(max-width: 768px) 30vw, (max-width: 1024px) 16vw, 130px"
                    className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
                  />

                  {/* Subtle top vignette */}
                  <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/15 pointer-events-none" />

                  {/* Golden Amber Multi-Stop Gradient Overlay */}
                  <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-amber-card-from via-amber-badge-bg/92 to-transparent flex flex-col justify-end items-center pb-2 px-1.5 text-center pointer-events-none">
                    {card.subtitle.map((line, lineIdx) => (
                      <span
                        key={lineIdx}
                        className="block text-[10.5px] sm:text-[11px] xl:text-xs font-extrabold text-white leading-[1.18] tracking-tight drop-shadow-xs"
                      >
                        {line}
                      </span>
                    ))}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* CTA Button -> /map/pengunjung */}
          <Link
            href="/map/pengunjung?from=fungsi"
            onClick={() => saveLandingReturnPosition("fungsi")}
            className="group mt-auto lg:mt-0 w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-5 sm:px-6 py-2.5 rounded-xl bg-surface-white hover:bg-brand-orange text-amber-cta-ink hover:text-white font-extrabold text-[13px] xl:text-sm border-2 border-brand-orange shadow-cta-orange hover:shadow-cta-orange-hover hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-[transform,background-color,border-color,color,box-shadow] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none motion-reduce:hover:transform-none"
          >
            <span>Jelajahi UMKM</span>
            <Icon
              icon="lucide:arrow-right"
              className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
            />
          </Link>
        </motion.div>

        {/* Subtle structural hairline divider between pillars on mobile only */}
        <div
          aria-hidden="true"
          className="md:hidden w-full max-w-[480px] mx-auto border-t border-border-cream"
        />

        {/* ================================================================ */}
        {/* CENTER COLUMN: TARGET SLOT FOR TRAVELING BOGOR YELLOW MAP        */}
        {/* Pure CSS radial-gradient ambient glow (zero GPU Gaussian blur)   */}
        {/* ================================================================ */}
        <div className="hidden lg:flex lg:w-auto flex-col items-center justify-center">
          <div
            id="fungsi-map-slot"
            className="relative lg:w-[235px] lg:h-[235px] xl:w-[265px] xl:h-[265px] 2xl:w-[290px] 2xl:h-[290px] flex items-center justify-center pointer-events-none"
          >
            <div
              style={{
                background:
                  "radial-gradient(circle, color-mix(in srgb, var(--color-primary) 26%, transparent) 0%, transparent 70%)",
              }}
              className="absolute inset-2 rounded-full pointer-events-none"
              aria-hidden="true"
            />
          </div>
        </div>

        {/* ================================================================ */}
        {/* RIGHT COLUMN: RISET LOKASI USAHA (1 viewport observer + stagger) */}
        {/* ================================================================ */}
        <motion.div
          variants={prefersReducedMotion ? REDUCED_COLUMN_VARIANTS : COLUMN_VARIANTS}
          initial="hidden"
          animate={prefersReducedMotion ? "visible" : undefined}
          whileInView="visible"
          viewport={{ once: true, amount: 0.12 }}
          className="w-full min-w-0 flex flex-col items-start text-left lg:items-end lg:text-right max-w-[480px] md:max-w-none mx-auto md:mx-0"
        >
          {/* Heading */}
          <h2
            data-collide="true"
            className="text-[1.35rem] sm:text-2xl lg:text-[22px] xl:text-[25px] font-black text-secondary tracking-tight leading-[1.18] mb-2 sm:mb-2.5 text-left lg:text-right break-words min-w-0"
          >
            RISET LOKASI USAHA
          </h2>

          {/* Pill Badge */}
          <span
            data-collide="true"
            className="inline-flex items-center px-2.5 py-0.5 rounded-md bg-amber-badge-bg text-amber-badge-ink text-[11px] sm:text-xs font-extrabold shadow-xs mb-3 lg:ml-auto"
          >
            Fitur Unggulan
          </span>

          {/* Subtitle / Description */}
          <p className="text-sm sm:text-[15px] leading-[1.58] font-medium text-amber-body-ink max-w-[380px] md:min-h-[3.2em] mb-4 sm:mb-5 lg:mb-6 text-left lg:text-right">
            Teliti kondisi spasial di sekitar calon lokasi usaha sebagai
            informasi pendukung.
          </p>

          {/* 3 Horizontal Feature Cards */}
          <div className="grid grid-cols-3 gap-2 sm:gap-2.5 lg:gap-3 w-full max-w-[390px] mb-5 sm:mb-6 lg:ml-auto">
            {RISET_CARDS.map((card) => (
              <motion.div
                key={card.title}
                variants={prefersReducedMotion ? REDUCED_CARD_VARIANTS : CARD_VARIANTS}
                className="min-w-0"
              >
                <div
                  data-collide="true"
                  className="group relative aspect-[1/1.08] sm:aspect-[1/1.05] w-full rounded-xl sm:rounded-2xl overflow-hidden bg-stone-900 shadow-feature-card ring-1 ring-amber-900/15 text-center"
                >
                  <Image
                    src={card.image}
                    alt={card.alt}
                    fill
                    sizes="(max-width: 768px) 30vw, (max-width: 1024px) 16vw, 130px"
                    className="object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03] motion-reduce:transition-none"
                  />

                  {/* Subtle top vignette */}
                  <div className="absolute inset-0 bg-gradient-to-b from-black/15 via-transparent to-black/15 pointer-events-none" />

                  {/* Golden Amber Multi-Stop Gradient Overlay */}
                  <div className="absolute inset-x-0 bottom-0 h-[62%] bg-gradient-to-t from-amber-card-from via-amber-badge-bg/92 to-transparent flex flex-col justify-end items-center pb-2 px-1.5 text-center pointer-events-none">
                    {card.subtitle.map((line, lineIdx) => (
                      <span
                        key={lineIdx}
                        className="block text-[10.5px] sm:text-[11px] xl:text-xs font-extrabold text-white leading-[1.18] tracking-tight drop-shadow-xs"
                      >
                        {line}
                      </span>
                    ))}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* CTA Button -> /map/calon-usaha */}
          <Link
            href="/map/calon-usaha?from=fungsi"
            onClick={() => saveLandingReturnPosition("fungsi")}
            className="group mt-auto lg:mt-0 w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] px-5 sm:px-6 py-2.5 rounded-xl bg-surface-white hover:bg-brand-orange text-amber-cta-ink hover:text-white font-extrabold text-[13px] xl:text-sm border-2 border-brand-orange shadow-cta-orange hover:shadow-cta-orange-hover hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-[transform,background-color,border-color,color,box-shadow] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none motion-reduce:hover:transform-none lg:ml-auto"
          >
            <span>Riset Lokasi Usaha</span>
            <Icon
              icon="lucide:arrow-right"
              className="w-4 h-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none"
            />
          </Link>
        </motion.div>
      </div>
    </section>
  );
}
