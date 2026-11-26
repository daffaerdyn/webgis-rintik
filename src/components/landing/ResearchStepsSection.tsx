"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { Compass, ArrowRight } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { useGSAP } from "@gsap/react";
import { usePortalTarget } from "./usePortalTarget";
import { useSafeReducedMotion } from "./useSafeReducedMotion";
import { scrollToLandingSection } from "./scrollNavigation";
import { useLandingScrollVersion } from "./LandingSmoothScroll";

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

interface ResearchStepsSectionProps {
  overlayHost?: HTMLElement | null;
}

export function ResearchStepsSection({
  overlayHost: providedOverlayHost,
}: ResearchStepsSectionProps = {}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const scrollVersion = useLandingScrollVersion();
  const rootRef = useRef<HTMLDivElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const contentWrapperRef = useRef<HTMLDivElement>(null);
  const dimOverlayRef = useRef<HTMLDivElement>(null);
  const shutterTopRef = useRef<HTMLDivElement>(null);
  const shutterBottomRef = useRef<HTMLDivElement>(null);
  const text1Ref = useRef<HTMLDivElement>(null);
  const text2Ref = useRef<HTMLDivElement>(null);
  const footerRef = useRef<HTMLElement>(null);
  const fallbackOverlayHost = usePortalTarget("landing-fixed-overlays");
  const overlayHost =
    providedOverlayHost !== undefined ? providedOverlayHost : fallbackOverlayHost;

  useGSAP(
    () => {
      const isTouchGuard =
        ScrollTrigger.isTouch === 1 ||
        window.matchMedia("(hover: none) and (pointer: coarse)").matches;
      if (!scrollVersion || (!isTouchGuard && !ScrollSmoother.get())) return;
      if (!overlayHost || !sectionRef.current || !rootRef.current) return;

      // Initial GPU-composited state (ss2)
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
      const isTouchPrimary =
        ScrollTrigger.isTouch === 1 ||
        window.matchMedia("(hover: none) and (pointer: coarse)").matches;

      if (footerRef.current) {
        gsap.set(footerRef.current, { pointerEvents: "none" });
      }
      if (contentWrapperRef.current) {
        gsap.set(contentWrapperRef.current, {
          filter: "blur(0px)",
          opacity: 1,
        });
      }

      // Master Pinned Timeline synced cleanly with ScrollSmoother (desktop) or native fixed pin (touch)
      // Pin at "top top" whenever the full-screen section fits the viewport so
      // the previous section clears 100% and nothing is clipped before shutters close.
      const HOLD = 1.0;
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
          end: () => (window.innerWidth < 768 ? "+=3400" : "+=6200"),
          pin: true,
          pinSpacing: true,
          anticipatePin: isTouchPrimary ? 0 : 1,
          scrub: isTouchPrimary ? true : 0.15,
          invalidateOnRefresh: true,
          refreshPriority: -1,
        },
      });

      // Hold beat (t = 0 -> 1.0): Section rests full-screen & crisp before transition starts
      tl.to({}, { duration: HOLD }, 0);

      // Phase A (t = 0.85 -> 2.85, ss2 -> ss3): Shutters glide in to cover navbar (~22% screen)
      tl.fromTo(
        shutterTopRef.current,
        { yPercent: -100 },
        {
          yPercent: -56,
          ease: "none",
          duration: 2.0,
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
            duration: 2.0,
            immediateRender: false,
          },
          HOLD
        )
        // Phase B (t = 2.85 -> 8.25, ss3 -> ss4 -> ss6): Gentle, slow inward glide
        .to(
          shutterTopRef.current,
          {
            yPercent: -16,
            ease: "none",
            duration: 5.4,
          },
          HOLD + 2.0
        )
        .to(
          shutterBottomRef.current,
          {
            yPercent: 16,
            ease: "none",
            duration: 5.4,
          },
          HOLD + 2.0
        )
        // Phase C (t = 8.25 -> 9.65, ss6 -> ss9): Shutters finish closing 100% seamlessly
        .to(
          shutterTopRef.current,
          {
            yPercent: 0,
            ease: "none",
            duration: 1.4,
          },
          HOLD + 7.4
        )
        .to(
          shutterBottomRef.current,
          {
            yPercent: 0,
            ease: "none",
            duration: 1.4,
          },
          HOLD + 7.4
        );

      // Continuous progressive backdrop dimming (GPU opacity on touch phones; blur on desktop)
      if (isTouchPrimary) {
        tl.fromTo(
          contentWrapperRef.current,
          { opacity: 1 },
          {
            opacity: 0.25,
            ease: "none",
            duration: 8.0,
            immediateRender: false,
          },
          HOLD
        ).fromTo(
          dimOverlayRef.current,
          { opacity: 0 },
          {
            opacity: 0.82,
            ease: "none",
            duration: 8.0,
            immediateRender: false,
          },
          HOLD
        );
      } else {
        tl.fromTo(
          contentWrapperRef.current,
          { filter: "blur(0px)" },
          {
            filter: "blur(18px)",
            ease: "none",
            duration: 8.0,
            immediateRender: false,
          },
          HOLD
        ).fromTo(
          dimOverlayRef.current,
          { opacity: 0 },
          {
            opacity: 0.78,
            ease: "none",
            duration: 8.0,
            immediateRender: false,
          },
          HOLD
        );
      }

      // ss4: "Pilih lokasi tepat."
      tl.fromTo(
        text1Ref.current,
        { opacity: 0, y: 10 },
        { opacity: 1, y: 0, ease: "power2.out", duration: 0.9 },
        HOLD + 2.1
      )
        .to(
          text1Ref.current,
          {
            opacity: 0,
            y: -10,
            ease: "power2.in",
            duration: 0.8,
          },
          HOLD + 4.1
        )
        // ss6: "Wujudkan bisnis hebat."
        .fromTo(
          text2Ref.current,
          { opacity: 0, y: 10 },
          { opacity: 1, y: 0, ease: "power2.out", duration: 0.9 },
          HOLD + 5.0
        )
        .to(
          text2Ref.current,
          {
            opacity: 0,
            y: -10,
            ease: "power2.in",
            duration: 0.8,
          },
          HOLD + 6.9
        );

      // Full-Screen Amber Footer Reveal (ss9, t = 9.55 -> 10.65)
      tl.fromTo(
        footerRef.current,
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          ease: "power2.out",
          duration: 1.1,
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
        HOLD + 8.7
      ).to({}, { duration: 0.6 }, HOLD + 9.8);

      const rafId = window.requestAnimationFrame(() => {
        ScrollTrigger.refresh();
        window.dispatchEvent(new Event("rintik:scroll-update"));
      });

      return () => {
        window.cancelAnimationFrame(rafId);
      };
    },
    { scope: rootRef, dependencies: [overlayHost, scrollVersion], revertOnUpdate: true }
  );

  const handleScrollTo = (
    e: React.MouseEvent<HTMLAnchorElement>,
    targetId: string
  ) => {
    e.preventDefault();
    scrollToLandingSection(targetId);
  };

  const fixedOverlays = (
    <>
      {/* Dimming Overlay in the slit (z-[65]) */}
      <div
        ref={dimOverlayRef}
        aria-hidden="true"
        className="fixed inset-0 bg-black z-[65] opacity-0 pointer-events-none"
      />

      {/* Top Amber Shutter (z-[70] > Navbar z-[60]): fixed 51dvh height, animated via yPercent */}
      <div
        ref={shutterTopRef}
        aria-hidden="true"
        style={{ transform: "translate3d(0, -100%, 0)", willChange: "transform" }}
        className="fixed top-0 left-0 w-full h-[51dvh] bg-primary z-[70] pointer-events-none"
      />

      {/* Bottom Amber Shutter (z-[70]): fixed 51dvh height, animated via yPercent */}
      <div
        ref={shutterBottomRef}
        aria-hidden="true"
        style={{ transform: "translate3d(0, 100%, 0)", willChange: "transform" }}
        className="fixed bottom-0 left-0 w-full h-[51dvh] bg-primary z-[70] pointer-events-none"
      />

      {/* Central Slit Texts (z-[75]): ss4 & ss6 */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-[75] flex items-center justify-center pointer-events-none px-6"
      >
        {/* Text 1 (ss4): "Pilih lokasi tepat." */}
        <div
          ref={text1Ref}
          className="absolute inset-0 flex items-center justify-center opacity-0"
        >
          <h2 className="text-white text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-center drop-shadow-lg select-none px-4">
            Pilih lokasi tepat.
          </h2>
        </div>

        {/* Text 2 (ss6): "Wujudkan bisnis hebat." */}
        <div
          ref={text2Ref}
          className="absolute inset-0 flex items-center justify-center opacity-0"
        >
          <h2 className="text-white text-3xl sm:text-5xl md:text-6xl font-bold tracking-tight text-center drop-shadow-lg select-none px-4">
            Wujudkan bisnis hebat.
          </h2>
        </div>
      </div>

      {/* Full-Screen Amber Footer (z-[80]): ss9 */}
      <footer
        ref={footerRef}
        className="fixed inset-0 z-[80] bg-primary flex flex-col items-center justify-center px-6 sm:px-10 md:px-24 py-10 sm:py-14 text-center opacity-0 pointer-events-none selection:bg-black selection:text-primary"
      >
        <div className="w-full max-w-4xl lg:max-w-5xl flex flex-col items-center justify-between h-full max-h-[600px] sm:max-h-[680px] md:max-h-[740px] lg:max-h-[800px] my-auto">
          {/* Top: Red Vertical Logo & Subtitle */}
          <div className="flex flex-col items-center">
            <Image
              src="/img/LOGO/red-vertical.png"
              alt="Logo RINTIK Merah"
              width={286}
              height={178}
              priority
              className="h-24 sm:h-32 md:h-40 lg:h-42 w-auto object-contain mx-auto mb-4 sm:mb-6 select-none"
            />
            <div className="space-y-1 sm:space-y-2">
              <p className="text-secondary font-bold text-base sm:text-xl md:text-2xl lg:text-3xl tracking-normal sm:tracking-wide text-center leading-snug sm:leading-relaxed">
                RINTIK — Ruang Informasi Titik Industri Kreatif
              </p>
              <p className="text-secondary font-bold text-base sm:text-xl md:text-2xl lg:text-3xl tracking-normal sm:tracking-wide text-center leading-snug sm:leading-relaxed">
                Kota Bogor, Jawa Barat.
              </p>
            </div>
          </div>

          {/* Middle: White Bold Hashtag Statement */}
          <div className="my-auto py-3 sm:py-5">
            <h2 className="text-white font-black text-xl sm:text-2xl md:text-3xl lg:text-4xl tracking-tight text-center select-none">
              #Terpetakan.
            </h2>
          </div>

          {/* Bottom: Red Navigation Links & Copyright */}
          <div className="w-full flex flex-col items-center gap-4 sm:gap-5">
            <nav
              aria-label="Navigasi Footer RINTIK"
              className="flex items-center justify-center gap-8 sm:gap-14 md:gap-16 text-xs sm:text-sm md:text-base font-extrabold text-secondary tracking-widest"
            >
              <a
                href="#beranda"
                onClick={(e) => handleScrollTo(e, "beranda")}
                className="hover:text-black transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-secondary focus-visible:rounded"
              >
                BERANDA
              </a>
              <a
                href="#tentang"
                onClick={(e) => handleScrollTo(e, "tentang")}
                className="hover:text-black transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-secondary focus-visible:rounded"
              >
                TENTANG
              </a>
              <a
                href="#fungsi"
                onClick={(e) => handleScrollTo(e, "fungsi")}
                className="hover:text-black transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-secondary focus-visible:rounded"
              >
                FUNGSI
              </a>
            </nav>

            <p className="text-secondary font-semibold text-xs sm:text-sm tracking-wide">
              &copy; 2026 RINTIK. All rights reserved.
            </p>
          </div>
        </div>
      </footer>
    </>
  );

  return (
    <div ref={rootRef} className="relative w-full">
      {/* ================================================================ */}
      {/* PINNED SECTION: Research Steps (01, 02, 03 + CTA Button)         */}
      {/* Normal stacking order so LandingNavbar (z-[60]) stays visible    */}
      {/* until the top yellow shutter (z-[70]) descends in ss3.           */}
      {/* ================================================================ */}
      <section
        ref={sectionRef}
        id="langkah-riset"
        className="relative z-20 w-full min-h-dvh flex flex-col justify-center bg-bg-cream scroll-mt-20 pt-20 pb-6 sm:pt-22 sm:pb-8 md:pt-24 md:pb-10 lg:pt-22 lg:pb-16 [@media(max-height:740px)]:pb-4 [@media(min-width:1024px)_and_(max-height:740px)]:pt-20 [@media(min-width:1024px)_and_(max-height:740px)]:pb-10 px-5 sm:px-6 md:px-10 lg:px-20 xl:px-24 border-t border-border-cream selection:bg-secondary selection:text-white"
      >
        <div
          ref={contentWrapperRef}
          className="w-full max-w-[1360px] 2xl:max-w-[1440px] mx-auto"
        >
          {/* Section Header */}
          <div className="text-center max-w-3xl mx-auto mb-5 sm:mb-7 md:mb-8 [@media(max-height:740px)]:mb-4">
            <h2 className="text-[1.5rem] sm:text-3xl md:text-[2.25rem] lg:text-[2.5rem] font-extrabold text-secondary leading-[1.18] tracking-tight mb-2 sm:mb-2.5 break-words min-w-0">
              Riset Lokasi dalam 3 Langkah Cepat
            </h2>
            <p className="text-stone-700 text-base leading-[1.55] max-w-xl mx-auto">
              Lakukan riset awal kondisi spasial calon lokasi usaha secara sistematis
              sebelum membuat keputusan sewa ruko melalui panduan berbasis data
              spasial.
            </p>
          </div>

          {/* 3 Horizontal Step Cards: swipeable horizontal strip on HP (<640px), 3-col grid on Tablet & Desktop (>=640px) */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={prefersReducedMotion ? { opacity: 1, y: 0 } : undefined}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.1 }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { duration: 0.55, delay: 0.06, ease: [0.16, 1, 0.3, 1] }
            }
            className="-mx-5 px-5 sm:mx-0 sm:px-0 py-2 -my-2 sm:py-0 sm:my-0 flex flex-row sm:grid sm:grid-cols-3 gap-3.5 sm:gap-4 md:gap-5 lg:gap-7 overflow-x-auto overflow-y-hidden touch-pan-x touch-pan-y sm:overflow-visible sm:touch-auto snap-x snap-mandatory sm:snap-none items-stretch scroll-pl-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden after:content-[''] after:w-1.5 after:shrink-0 sm:after:hidden"
          >
            {RESEARCH_STEPS.map((step) => (
              <article
                key={step.number}
                className="w-[78%] shrink-0 sm:w-auto sm:shrink snap-start self-stretch flex flex-col min-w-0 bg-surface-white p-3.5 sm:p-4 md:p-5 lg:p-5 [@media(max-height:740px)]:p-3.5 rounded-2xl sm:rounded-3xl border border-stone-200/80 shadow-sm sm:shadow-md md:hover:-translate-y-1 transition-transform duration-200 motion-reduce:transition-none"
              >
                {/* Image Container: 16:9 / 16:10 static frame + enlarged step number */}
                <div className="relative w-full aspect-[16/9] sm:aspect-[16/10] [@media(max-height:740px)]:aspect-[16/9] rounded-xl sm:rounded-2xl overflow-hidden shrink-0 border border-stone-100 mb-3 sm:mb-3.5 lg:mb-4 [@media(max-height:740px)]:mb-2.5">
                  <Image
                    src={step.imageSrc}
                    alt={step.imageAlt}
                    fill
                    sizes="(max-width: 639px) 78vw, 31vw"
                    className="object-cover"
                  />
                  <div className="absolute top-2.5 left-2.5 sm:top-2.5 sm:left-2.5 md:top-3 md:left-3 lg:top-3.5 lg:left-3.5 bg-secondary text-white text-lg sm:text-lg md:text-xl lg:text-[1.625rem] font-black leading-none tracking-tight tabular-nums px-3 py-1.5 sm:px-3 sm:py-1.5 md:px-3.5 md:py-2 lg:px-4 lg:py-2 rounded-lg sm:rounded-xl shadow-md select-none">
                    {step.number}
                  </div>
                </div>

                {/* Content Container */}
                <div className="flex flex-col flex-1 text-left min-w-0">
                  <h3 className="text-[1.0625rem] sm:text-base md:text-lg lg:text-[1.25rem] font-extrabold text-stone-900 leading-[1.25] tracking-tight mb-1.5 sm:mb-2 break-words">
                    {step.title}
                  </h3>
                  <p className="text-stone-600 text-[15px] sm:text-[13.5px] md:text-[15px] lg:text-base leading-[1.5] sm:leading-[1.55]">
                    {step.description}
                  </p>
                </div>
              </article>
            ))}
          </motion.div>

          {/* Bottom CTA to start research */}
          <div className="text-center mt-5 sm:mt-6 md:mt-7 [@media(max-height:740px)]:mt-4">
            <Link
              href="/map/calon-usaha"
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 sm:gap-2.5 min-h-[48px] px-4 sm:px-8 py-3 sm:py-3.5 rounded-xl bg-secondary hover:bg-brand-red-dark text-white font-bold text-[13.5px] sm:text-base shadow-lg active:scale-[0.98] transition-[transform,background-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none"
            >
              <Compass className="w-4.5 h-4.5 sm:w-5 sm:h-5 shrink-0" aria-hidden="true" />
              <span>Mulai Riset Lokasi Usaha Sekarang</span>
              <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* Fixed viewport overlays portaled outside #smooth-wrapper */}
      {overlayHost ? createPortal(fixedOverlays, overlayHost) : null}
    </div>
  );
}
