"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { motion, type Variants } from "framer-motion";
import { Compass, ArrowRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { useGSAP } from "@gsap/react";
import { usePortalTarget } from "./usePortalTarget";
import { useSafeReducedMotion } from "./useSafeReducedMotion";
import {
  saveLandingReturnPosition,
  scrollToLandingSection,
} from "./scrollNavigation";
import { useScrollVersion } from "./SmoothScroll";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother, useGSAP);
}

interface StepItem {
  number: string;
  title: string;
  description: string;
  imageSrc: string;
  imageAlt: string;
}

const RESEARCH_STEPS: StepItem[] = [
  {
    number: "01",
    title: "Tentukan Titik Usaha",
    description:
      "Pilih kategori usahamu, lalu tandai titik calon lokasi langsung di peta Kota Bogor.",
    imageSrc: "/img/point-location.jpg",
    imageAlt: "Tentukan Titik Lokasi Usaha di Peta Bogor",
  },
  {
    number: "02",
    title: "Atur Radius Analisis",
    description:
      "Atur jangkauan buffer dari 250 m hingga 5 km untuk memetakan sebaran UMKM sejenis.",
    imageSrc: "/img/map-buffer.jpg",
    imageAlt: "Atur Radius Analisis Buffer dan UMKM Sejenis",
  },
  {
    number: "03",
    title: "Lihat Insight Spasial",
    description:
      "Lihat jumlah UMKM sejenis serta jarak ke jalan dan sekolah terdekat sebagai informasi pendukung.",
    imageSrc: "/img/map-route.jpg",
    imageAlt: "Lihat Insight Spasial dan Hasil Analisis Lokasi",
  },
];

const STEPS_GRID_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.07,
    },
  },
};

const REDUCED_STEPS_GRID_VARIANTS: Variants = {
  hidden: {},
  visible: {
    transition: { duration: 0 },
  },
};

const STEP_CARD_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: {
      duration: 0.48,
      ease: [0.16, 1, 0.3, 1],
    },
  },
};

const REDUCED_STEP_CARD_VARIANTS: Variants = {
  hidden: { opacity: 1, y: 0 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0 },
  },
};

interface StepsFooterProps {
  overlayHost?: HTMLElement | null;
}

export function StepsFooter({
  overlayHost: providedOverlayHost,
}: StepsFooterProps = {}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const scrollVersion = useScrollVersion();
  const rootRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const contentWrapperRef = useRef<HTMLDivElement>(null);
  const overlayContainerRef = useRef<HTMLDivElement>(null);
  const dimOverlayRef = useRef<HTMLDivElement>(null);
  const shutterTopRef = useRef<HTMLDivElement>(null);
  const shutterBottomRef = useRef<HTMLDivElement>(null);
  const text1Ref = useRef<HTMLDivElement>(null);
  const text2Ref = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const fallbackOverlayHost = usePortalTarget(
    "landing-fixed-overlays",
    providedOverlayHost === undefined
  );
  const overlayHost =
    providedOverlayHost !== undefined ? providedOverlayHost : fallbackOverlayHost;

  useGSAP(
    () => {
      if (!scrollVersion || !overlayHost || !sectionRef.current || !rootRef.current) {
        return;
      }

      const overlayContainer = overlayContainerRef.current;
      let lastOverlayVisible: boolean | null = null;
      const setOverlayVisible = (visible: boolean) => {
        if (!overlayContainer || lastOverlayVisible === visible) return;
        lastOverlayVisible = visible;
        overlayContainer.style.visibility = visible ? "visible" : "hidden";
      };

      // Keep fixed overlays hidden (visibility: hidden) while user scrolls Hero -> Chart
      setOverlayVisible(false);

      // Initial GPU-composited states (transform & opacity ONLY, zero CSS filter blur)
      gsap.set(shutterTopRef.current, {
        x: 0,
        y: 0,
        yPercent: -100,
        force3D: true,
      });
      gsap.set(shutterBottomRef.current, {
        x: 0,
        y: 0,
        yPercent: 100,
        force3D: true,
      });
      gsap.set(
        [
          dimOverlayRef.current,
          text1Ref.current,
          text2Ref.current,
          footerRef.current,
        ],
        {
          opacity: 0,
        }
      );

      const hasSmoother = Boolean(ScrollSmoother.get());
      const isTouchPrimary =
        ScrollTrigger.isTouch === 1 ||
        window.matchMedia("(hover: none) and (pointer: coarse)").matches;

      if (footerRef.current) {
        gsap.set(footerRef.current, { pointerEvents: "none" });
      }
      if (contentWrapperRef.current) {
        gsap.set(contentWrapperRef.current, {
          opacity: 1,
          scale: 1,
          force3D: true,
        });
      }

      // Master Pinned Timeline synced with ScrollSmoother transform pinning
      const HOLD = 0.75;
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: sectionRef.current,
          start: () => {
            const el = sectionRef.current;
            if (!el) return "top top";
            return el.offsetHeight > window.innerHeight + 8
              ? "bottom bottom"
              : "top top";
          },
          end: () => {
            if (window.innerWidth < 768) return "+=2350";
            if (window.innerWidth < 1024) return "+=2650";
            return "+=2950";
          },
          pin: true,
          pinSpacing: true,
          anticipatePin: hasSmoother || isTouchPrimary ? 0 : 1,
          scrub: hasSmoother || isTouchPrimary ? true : 0.2,
          invalidateOnRefresh: true,
          refreshPriority: -1,
          onEnter: () => setOverlayVisible(true),
          onEnterBack: () => setOverlayVisible(true),
          onLeaveBack: () => setOverlayVisible(false),
          onUpdate: (self) => {
            setOverlayVisible(self.isActive || self.progress > 0);
            if (footerRef.current) {
              footerRef.current.style.pointerEvents =
                self.progress >= 0.88 ? "auto" : "none";
            }
          },
          onRefresh: (self) => {
            setOverlayVisible(self.isActive || self.progress > 0);
            if (footerRef.current) {
              footerRef.current.style.pointerEvents =
                self.progress >= 0.88 ? "auto" : "none";
            }
          },
        },
      });

      // Hold beat: Section rests crisp before shutters begin closing
      tl.to({}, { duration: HOLD }, 0);

      // Phase A: Shutters glide in to cover top/bottom edges (~22% screen)
      tl.fromTo(
        shutterTopRef.current,
        { yPercent: -100 },
        {
          yPercent: -56,
          ease: "none",
          duration: 1.8,
          immediateRender: false,
        },
        HOLD
      )
        .fromTo(
          shutterBottomRef.current,
          { yPercent: 100 },
          {
            yPercent: 56,
            ease: "none",
            duration: 1.8,
            immediateRender: false,
          },
          HOLD
        )
        // Phase B: Smooth inward glide while slit texts appear
        .to(
          shutterTopRef.current,
          {
            yPercent: -16,
            ease: "none",
            duration: 4.8,
          },
          HOLD + 1.8
        )
        .to(
          shutterBottomRef.current,
          {
            yPercent: 16,
            ease: "none",
            duration: 4.8,
          },
          HOLD + 1.8
        )
        // Phase C: Shutters finish closing 100% seamlessly
        .to(
          shutterTopRef.current,
          {
            yPercent: 0,
            ease: "none",
            duration: 1.3,
          },
          HOLD + 6.6
        )
        .to(
          shutterBottomRef.current,
          {
            yPercent: 0,
            ease: "none",
            duration: 1.3,
          },
          HOLD + 6.6
        );

      // Pure GPU-composited backdrop dimming on ALL devices (zero per-frame blur rasterization)
      tl.fromTo(
        contentWrapperRef.current,
        { opacity: 1, scale: 1 },
        {
          opacity: 0.22,
          scale: 0.985,
          ease: "none",
          duration: 7.2,
          immediateRender: false,
        },
        HOLD
      ).fromTo(
        dimOverlayRef.current,
        { opacity: 0 },
        {
          opacity: 0.84,
          ease: "none",
          duration: 7.2,
          immediateRender: false,
        },
        HOLD
      );

      // Stage 6: "Pilih lokasi tepat."
      tl.fromTo(
        text1Ref.current,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, ease: "power2.out", duration: 0.85 },
        HOLD + 1.9
      )
        .to(
          text1Ref.current,
          {
            opacity: 0,
            y: -10,
            ease: "power2.in",
            duration: 0.75,
          },
          HOLD + 3.7
        )
        // Stage 7: "Wujudkan bisnis hebat."
        .fromTo(
          text2Ref.current,
          { opacity: 0, y: 10 },
          { opacity: 1, y: 0, ease: "power2.out", duration: 0.85 },
          HOLD + 4.5
        )
        .to(
          text2Ref.current,
          {
            opacity: 0,
            y: -10,
            ease: "power2.in",
            duration: 0.75,
          },
          HOLD + 6.2
        );

      // Stage 8: Full-Screen Amber Footer Reveal
      tl.fromTo(
        footerRef.current,
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          ease: "power2.out",
          duration: 1.0,
          onStart: () => {
            if (footerRef.current) {
              footerRef.current.style.pointerEvents = "auto";
            }
          },
          onReverseComplete: () => {
            if (footerRef.current) {
              footerRef.current.style.pointerEvents = "none";
            }
          },
        },
        HOLD + 7.8
      ).to({}, { duration: 0.5 }, HOLD + 8.8);
    },
    {
      scope: rootRef,
      dependencies: [overlayHost, scrollVersion],
      revertOnUpdate: true,
    }
  );

  const handleScrollTo = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetId: string
  ) => {
    e.preventDefault();
    scrollToLandingSection(targetId);
  };

  const footerContent = (
    <div className="w-full max-w-3xl lg:max-w-4xl flex flex-col items-center justify-between h-full max-h-[460px] sm:max-h-[520px] md:max-h-[560px] lg:max-h-[600px] my-auto">
      {/* Top: Red Vertical Logo & Subtitle */}
      <div className="flex flex-col items-center">
        <Image
          src="/img/LOGO/red-vertical.png"
          alt="Logo RINTIK Merah"
          width={286}
          height={178}
          className="h-20 sm:h-24 md:h-28 lg:h-32 w-auto object-contain mx-auto mb-3 sm:mb-4 select-none"
        />
        <div className="space-y-1 sm:space-y-1.5">
          <p className="text-secondary font-bold text-sm sm:text-base md:text-lg lg:text-xl tracking-normal sm:tracking-wide text-center leading-snug sm:leading-relaxed">
            RINTIK — Ruang Informasi Titik Industri Kreatif
          </p>
          <p className="text-secondary font-bold text-sm sm:text-base md:text-lg lg:text-xl tracking-normal sm:tracking-wide text-center leading-snug sm:leading-relaxed">
            Kota Bogor, Jawa Barat.
          </p>
        </div>
      </div>

      {/* Middle: White Bold Hashtag Statement */}
      <div className="my-auto py-2 sm:py-4">
        <h2 className="text-white font-black text-lg sm:text-xl md:text-2xl lg:text-3xl tracking-tight text-center select-none">
          #Terpetakan.
        </h2>
      </div>

      {/* Bottom: Red Navigation Links & Copyright */}
      <div className="w-full flex flex-col items-center gap-3 sm:gap-4">
        <nav
          aria-label="Navigasi Footer RINTIK"
          className="flex items-center justify-center gap-6 sm:gap-10 md:gap-12 text-xs sm:text-sm font-extrabold text-secondary tracking-widest"
        >
          <a
            href="#beranda"
            onClick={(e) => handleScrollTo(e, "beranda")}
            className="inline-flex items-center min-h-[40px] py-1.5 hover:text-black transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-secondary focus-visible:rounded"
          >
            BERANDA
          </a>
          <a
            href="#tentang"
            onClick={(e) => handleScrollTo(e, "tentang")}
            className="inline-flex items-center min-h-[40px] py-1.5 hover:text-black transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-secondary focus-visible:rounded"
          >
            TENTANG
          </a>
          <a
            href="#fungsi"
            onClick={(e) => handleScrollTo(e, "fungsi")}
            className="inline-flex items-center min-h-[40px] py-1.5 hover:text-black transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-secondary focus-visible:rounded"
          >
            FUNGSI
          </a>
        </nav>

        <p className="text-secondary font-semibold text-[11px] sm:text-xs tracking-wide">
          &copy; 2026 RINTIK. All rights reserved.
        </p>
      </div>
    </div>
  );

  // All fixed overlays share a single visibility-gated viewport wrapper so zero GPU layers
  // are composited while the user is scrolling through Hero, Story, Features, or Chart.
  const fixedOverlays = (
    <div
      ref={overlayContainerRef}
      className="fixed inset-0 z-[65] pointer-events-none invisible"
    >
      {/* Dimming Overlay in the slit */}
      <div
        ref={dimOverlayRef}
        aria-hidden="true"
        className="absolute inset-0 bg-black z-0 opacity-0 pointer-events-none"
      />

      {/* Top Amber Shutter: 52% of fixed viewport container (avoids mobile dvh resize jumps) */}
      <div
        ref={shutterTopRef}
        aria-hidden="true"
        style={{ transform: "translate3d(0, -100%, 0)", willChange: "transform" }}
        className="absolute top-0 left-0 w-full h-[52%] bg-primary z-10 pointer-events-none"
      />

      {/* Bottom Amber Shutter */}
      <div
        ref={shutterBottomRef}
        aria-hidden="true"
        style={{ transform: "translate3d(0, 100%, 0)", willChange: "transform" }}
        className="absolute bottom-0 left-0 w-full h-[52%] bg-primary z-10 pointer-events-none"
      />

      {/* Central Slit Texts: Stages 6 & 7 */}
      <div
        aria-hidden="true"
        className="absolute inset-0 z-20 flex items-center justify-center pointer-events-none px-6"
      >
        <div
          ref={text1Ref}
          className="absolute inset-0 flex items-center justify-center opacity-0"
        >
          <h2 className="text-white text-2xl sm:text-4xl md:text-[2.75rem] font-bold tracking-tight text-center drop-shadow-lg select-none px-4">
            Pilih lokasi tepat.
          </h2>
        </div>

        <div
          ref={text2Ref}
          className="absolute inset-0 flex items-center justify-center opacity-0"
        >
          <h2 className="text-white text-2xl sm:text-4xl md:text-[2.75rem] font-bold tracking-tight text-center drop-shadow-lg select-none px-4">
            Wujudkan bisnis hebat.
          </h2>
        </div>
      </div>

      {/* Full-Screen Amber Footer: Stage 8 */}
      <footer
        ref={footerRef}
        className="absolute inset-0 z-30 bg-primary flex flex-col items-center justify-center px-5 sm:px-8 md:px-14 py-6 sm:py-10 overflow-y-auto text-center opacity-0 pointer-events-none selection:bg-black selection:text-primary"
      >
        {footerContent}
      </footer>
    </div>
  );

  return (
    <div ref={rootRef} className="relative w-full">
      {/* ================================================================ */}
      {/* PINNED SECTION: Research Steps (01, 02, 03 + CTA Button)         */}
      {/* ================================================================ */}
      <section
        ref={sectionRef}
        id="langkah-riset"
        className="relative z-20 w-full min-h-svh flex flex-col justify-center bg-bg-cream scroll-mt-16 pt-16 pb-10 sm:pt-18 sm:pb-10 md:pt-16 md:pb-10 lg:pt-18 lg:pb-12 [@media(min-width:768px)_and_(max-height:680px)]:pt-11 [@media(min-width:768px)_and_(max-height:680px)]:pb-5 px-5 sm:px-7 md:px-10 lg:px-14 xl:px-16 selection:bg-secondary selection:text-white"
      >
        <div
          ref={contentWrapperRef}
          className="w-full max-w-[1200px] mx-auto"
        >
          {/* Section Header */}
          <div className="text-center max-w-[540px] md:max-w-2xl mx-auto mb-5 sm:mb-6 [@media(min-width:768px)_and_(max-height:680px)]:mb-2.5">
            <h2
              data-collide="true"
              className="text-[1.4rem] sm:text-2xl md:text-[1.75rem] lg:text-[2rem] [@media(min-width:768px)_and_(max-height:680px)]:text-[1.65rem] font-extrabold text-secondary leading-[1.18] tracking-tight mb-2 [@media(min-width:768px)_and_(max-height:680px)]:mb-1 break-words min-w-0"
            >
              Riset Lokasi dalam 3 Langkah Cepat
            </h2>
            <p className="text-stone-700 text-sm sm:text-[15px] [@media(min-width:768px)_and_(max-height:680px)]:text-[13.5px] leading-[1.58] max-w-lg mx-auto">
              Lakukan riset awal kondisi spasial calon lokasi usaha secara sistematis
              sebelum membuat keputusan sewa ruko melalui panduan berbasis data
              spasial.
            </p>
          </div>

          {/* 3 Research Step Cards (1 consolidated Framer Motion viewport observer) */}
          <motion.div
            variants={prefersReducedMotion ? REDUCED_STEPS_GRID_VARIANTS : STEPS_GRID_VARIANTS}
            initial="hidden"
            animate={prefersReducedMotion ? "visible" : undefined}
            whileInView="visible"
            viewport={{ once: true, amount: 0.1 }}
            className="w-full max-w-[540px] md:max-w-none mx-auto flex flex-col md:grid md:grid-cols-3 gap-3.5 sm:gap-4 md:gap-4 lg:gap-5 items-stretch"
          >
            {RESEARCH_STEPS.map((step) => (
              <motion.div
                key={step.number}
                variants={prefersReducedMotion ? REDUCED_STEP_CARD_VARIANTS : STEP_CARD_VARIANTS}
                className="min-w-0 flex"
              >
                <article className="group w-full flex flex-col min-w-0 bg-surface-white p-3.5 sm:p-4 lg:p-4 [@media(min-width:768px)_and_(max-height:680px)]:p-3 rounded-2xl border border-stone-200/80 shadow-sm md:shadow-md md:hover:-translate-y-1 transition-transform duration-200 motion-reduce:transition-none">
                  {/* Image Container: 16:9.5 frame + step number badge */}
                  <div className="relative w-full aspect-[16/9.5] [@media(min-width:768px)_and_(max-height:680px)]:aspect-[16/7.8] rounded-xl overflow-hidden shrink-0 border border-stone-100 mb-3 [@media(min-width:768px)_and_(max-height:680px)]:mb-2">
                    <Image
                      src={step.imageSrc}
                      alt={step.imageAlt}
                      fill
                      decoding="async"
                      sizes="(max-width: 767px) min(92vw, 540px), (max-width: 1279px) 30vw, 380px"
                      className="object-cover transition-transform duration-300 ease-out md:group-hover:scale-[1.025] motion-reduce:transition-none"
                    />
                    <div
                      data-collide="true"
                      className="absolute top-2.5 left-2.5 bg-secondary text-white text-sm sm:text-base lg:text-lg font-black leading-none tracking-tight tabular-nums px-2.5 py-1 md:px-3 md:py-1.5 rounded-lg shadow-md select-none"
                    >
                      {step.number}
                    </div>
                  </div>

                  {/* Content Container */}
                  <div className="flex flex-col flex-1 text-left min-w-0">
                    <h3 className="text-base sm:text-[17px] lg:text-[1.0625rem] font-extrabold text-stone-900 leading-[1.25] tracking-tight mb-1 break-words">
                      {step.title}
                    </h3>
                    <p className="text-stone-600 text-[13px] sm:text-[13.5px] [@media(min-width:768px)_and_(max-height:680px)]:text-[12.5px] leading-[1.52]">
                      {step.description}
                    </p>
                  </div>
                </article>
              </motion.div>
            ))}
          </motion.div>

          {/* Bottom CTA to start research */}
          <div className="w-full max-w-[540px] md:max-w-none mx-auto text-center mt-5 sm:mt-6 [@media(min-width:768px)_and_(max-height:680px)]:mt-3">
            <Link
              href="/map/calon-usaha?from=langkah-riset"
              onClick={() => saveLandingReturnPosition("langkah-riset")}
              data-collide="true"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[42px] [@media(min-width:768px)_and_(max-height:680px)]:min-h-[38px] px-5 sm:px-6 py-2.5 [@media(min-width:768px)_and_(max-height:680px)]:py-2 rounded-xl bg-secondary hover:bg-brand-red-dark text-white font-bold text-[13px] sm:text-sm leading-snug shadow-lg active:scale-[0.98] transition-[transform,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none"
            >
              <Compass className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Mulai Riset Lokasi Usaha Sekarang</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Fixed viewport overlays portaled outside scroll flow */}
      {overlayHost ? createPortal(fixedOverlays, overlayHost) : null}
    </div>
  );
}
