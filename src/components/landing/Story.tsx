"use client";

import { useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { useGSAP } from "@gsap/react";
import { useScrollVersion } from "./SmoothScroll";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother, useGSAP);
}

export function Story() {
  const scrollVersion = useScrollVersion();
  const stageRootRef = useRef<HTMLDivElement>(null);
  const containerRef = useRef<HTMLElement>(null);

  // Dedicated 1-wrapper = 1-timeline parallax & choreography refs
  const photoLeftEntryRef = useRef<HTMLDivElement>(null);
  const photoLeftRef = useRef<HTMLDivElement>(null);
  const photoRightEntryRef = useRef<HTMLDivElement>(null);
  const photoRightRef = useRef<HTMLDivElement>(null);

  const storyTextEntryRef = useRef<HTMLDivElement>(null);
  const storyTextShiftRef = useRef<HTMLDivElement>(null);
  const storyTextRedRef = useRef<HTMLDivElement>(null);
  const storyTextWhiteRef = useRef<HTMLDivElement>(null);

  const redBgRef = useRef<HTMLDivElement>(null);

  const mapCarryRef = useRef<HTMLDivElement>(null);
  const mapEntryRef = useRef<HTMLDivElement>(null);
  const mapShiftRef = useRef<HTMLDivElement>(null);
  const mapInnerScaleRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      if (!scrollVersion || !containerRef.current) return;

      const isMobile = () => window.innerWidth < 640;

      // Posisi Y peta di mobile: -135px agar tepat setengah bagian atas keluar di atas kotak merah
      const getInitialCenterMapY = () => (isMobile() ? -135 : 0);
      // Posisi Y teks di mobile: +88px agar seimbang di bawah peta dengan ruang bawah yang lega
      const getInitialCenterTextY = () => (isMobile() ? 88 : 0);
      // Posisi Y kotak merah di mobile: +36px
      const getRedBoxY = () => (isMobile() ? 36 : 0);

      // Pergeseran X dihitung dinamis berdasarkan lebar aktual redBgRef, text, & map
      const getShiftMapX = () => {
        if (isMobile()) return 0;
        const redW =
          redBgRef.current?.offsetWidth || Math.min(window.innerWidth * 0.9, 1040);
        const mapW = mapEntryRef.current?.offsetWidth || 290;
        const padRight = Math.max(28, Math.min(68, Math.round(redW * 0.06)));
        return Math.max(0, Math.round(redW / 2 - mapW / 2 - padRight));
      };

      const getShiftTextX = () => {
        if (isMobile()) return 0;
        const redW =
          redBgRef.current?.offsetWidth || Math.min(window.innerWidth * 0.9, 1040);
        const textW = storyTextEntryRef.current?.offsetWidth || 460;
        const padLeft = Math.max(32, Math.min(86, Math.round(redW * 0.08)));
        return -Math.max(0, Math.round((redW - textW) / 2 - padLeft));
      };

      const isTouchPrimary =
        ScrollTrigger.isTouch === 1 ||
        window.matchMedia("(hover: none) and (pointer: coarse)").matches;

      const mm = gsap.matchMedia();
      mm.add(
        {
          isMobile: "(max-width: 639px)",
          isSmUp: "(min-width: 640px)",
          isDesktop: "(min-width: 1024px)",
        },
        (context) => {
          const { isSmUp, isDesktop } = context.conditions ?? {
            isSmUp: false,
            isDesktop: false,
          };

          // Hitung posisi awal Y peta agar tersembunyi 100% di balik Hero
          const getInitialHiddenY = () => {
            const isDesk = window.innerWidth >= 768;
            const measuredHalf = mapEntryRef.current?.offsetHeight
              ? mapEntryRef.current.offsetHeight * 0.5
              : isDesk
                ? 155
                : 105;
            return -(window.innerHeight * 0.5 + measuredHalf + 45);
          };

          const hasSmoother = Boolean(ScrollSmoother.get());

          const getMasterPinDistance = () => {
            if (window.innerWidth < 768) return "+=1200";
            if (window.innerWidth < 1024) return "+=1450";
            return "+=1680";
          };

          // Kalkulasi dinamis jarak vertikal & skala menuju slot tengah Features (#fungsi-map-slot)
          const getTargetDeltaY = () => {
            if (!containerRef.current) return 680;
            const stageH = containerRef.current.offsetHeight;
            const fungsiEl = document.getElementById("fungsi");
            const slotEl = document.getElementById("fungsi-map-slot");
            if (!fungsiEl || !slotEl) return stageH * 0.85;
            const fungsiRect = fungsiEl.getBoundingClientRect();
            const slotRect = slotEl.getBoundingClientRect();
            const slotCenterFromFungsiTop =
              slotRect.top - fungsiRect.top + slotRect.height * 0.5;
            return stageH * 0.5 + slotCenterFromFungsiTop;
          };

          const getTargetScale = () => {
            if (!mapEntryRef.current) return 0.84;
            const slotEl = document.getElementById("fungsi-map-slot");
            if (!slotEl) return 0.84;
            const mapW =
              mapEntryRef.current.offsetWidth ||
              (window.innerWidth < 640 ? 250 : 420);
            const slotW = slotEl.offsetWidth || 350;
            return Number((slotW / mapW).toFixed(3));
          };

          // Initial GPU-composited states (minimal layers, zero layout properties)
          gsap.set(mapEntryRef.current, {
            xPercent: -50,
            yPercent: -50,
            x: 0,
            y: getInitialHiddenY(),
            scale: 0.92,
            opacity: 1,
            force3D: true,
          });
          gsap.set(mapShiftRef.current, { x: 0, y: 0, force3D: true });
          gsap.set(mapCarryRef.current, { x: 0, y: 0 });
          gsap.set(mapInnerScaleRef.current, { scale: 1 });

          gsap.set(storyTextEntryRef.current, {
            xPercent: -50,
            yPercent: -50,
            x: 0,
            y: getInitialCenterTextY() + 34,
            opacity: 0.85,
            force3D: true,
          });
          gsap.set(storyTextShiftRef.current, { x: 0, y: 0, force3D: true });
          gsap.set(storyTextRedRef.current, { opacity: 1 });
          gsap.set(storyTextWhiteRef.current, { opacity: 0 });

          gsap.set(redBgRef.current, {
            xPercent: -50,
            yPercent: -50,
            x: 0,
            y: getRedBoxY(),
            opacity: 0,
            scale: 0.95,
            force3D: true,
          });

          if (isSmUp) {
            gsap.set(photoLeftEntryRef.current, {
              y: 80,
              scale: 0.94,
              rotation: -1.5,
              force3D: true,
            });
            gsap.set(photoRightEntryRef.current, {
              y: 145,
              scale: 0.93,
              rotation: 1.5,
              force3D: true,
            });
            gsap.set([photoLeftRef.current, photoRightRef.current], {
              x: 0,
              y: 0,
              opacity: 1,
              scale: 1,
              force3D: true,
            });
          }

          // ------------------------------------------------------------------
          // TAHAP 1: MULTI-PLANE PARALLAX ENTRY (Hero -> Stage 2)
          // ------------------------------------------------------------------
          const entryTl = gsap.timeline({
            scrollTrigger: {
              trigger: containerRef.current,
              start: "top bottom",
              end: "top top",
              scrub: true,
              invalidateOnRefresh: true,
              refreshPriority: 3,
            },
          });

          entryTl
            .fromTo(
              mapEntryRef.current,
              { y: getInitialHiddenY, scale: 0.92 },
              {
                y: getInitialCenterMapY,
                scale: 1,
                ease: "none",
                duration: 1,
              },
              0
            )
            .fromTo(
              storyTextEntryRef.current,
              {
                y: () => getInitialCenterTextY() + 34,
                opacity: 0.85,
              },
              {
                y: getInitialCenterTextY,
                opacity: 1,
                ease: "none",
                duration: 1,
              },
              0
            );

          if (isSmUp) {
            entryTl
              .fromTo(
                photoLeftEntryRef.current,
                { y: 80, scale: 0.94, rotation: -1.5 },
                {
                  y: 0,
                  scale: 1,
                  rotation: 0,
                  ease: "none",
                  duration: 1,
                },
                0
              )
              .fromTo(
                photoRightEntryRef.current,
                { y: 145, scale: 0.93, rotation: 1.5 },
                {
                  y: 0,
                  scale: 1,
                  rotation: 0,
                  ease: "none",
                  duration: 1,
                },
                0
              );
          }

          // ------------------------------------------------------------------
          // TAHAP 2 -> 4: MASTER PINNED TIMELINE (SS2 -> SS3 -> SS4)
          // ------------------------------------------------------------------
          const masterTl = gsap.timeline({
            scrollTrigger: {
              id: "story-master",
              trigger: containerRef.current,
              start: "top top",
              end: getMasterPinDistance,
              pin: true,
              pinSpacing: true,
              anticipatePin: hasSmoother || isTouchPrimary ? 0 : 1,
              scrub: hasSmoother || isTouchPrimary ? true : 0.18,
              invalidateOnRefresh: true,
              refreshPriority: 2,
            },
          });

          if (isSmUp) {
            masterTl
              .to(
                photoLeftRef.current,
                { y: -8, duration: 0.28, ease: "none" },
                0
              )
              .to(
                photoRightRef.current,
                { y: 8, duration: 0.28, ease: "none" },
                0
              )
              .to(
                photoLeftRef.current,
                {
                  x: -36,
                  y: -56,
                  opacity: 0,
                  scale: 0.91,
                  duration: 1.1,
                  ease: "power1.inOut",
                },
                0.28
              )
              .to(
                photoRightRef.current,
                {
                  x: 36,
                  y: 56,
                  opacity: 0,
                  scale: 0.91,
                  duration: 1.1,
                  ease: "power1.inOut",
                },
                0.28
              );
          }

          masterTl
            .to(
              storyTextShiftRef.current,
              {
                x: getShiftTextX,
                duration: 1.45,
                ease: "sine.inOut",
              },
              0.3
            )
            .to(
              mapShiftRef.current,
              {
                x: getShiftMapX,
                duration: 1.45,
                ease: "sine.inOut",
              },
              0.3
            )
            .fromTo(
              redBgRef.current,
              { y: getRedBoxY, opacity: 0, scale: 0.95 },
              {
                y: getRedBoxY,
                opacity: 1,
                scale: 1,
                duration: 1.1,
                ease: "power2.out",
              },
              1.35
            )
            .to(
              storyTextRedRef.current,
              {
                opacity: 0,
                duration: 0.95,
                ease: "power1.out",
              },
              1.4
            )
            .to(
              storyTextWhiteRef.current,
              {
                opacity: 1,
                duration: 0.95,
                ease: "power1.out",
              },
              1.4
            )
            .to({}, { duration: 0.4 }, 2.45);

          // ------------------------------------------------------------------
          // TAHAP LANJUTAN (DESKTOP >= 1024px): TRANSFER PETA KE #fungsi
          // ------------------------------------------------------------------
          if (isDesktop) {
            const toFungsiTl = gsap.timeline({
              scrollTrigger: {
                trigger: containerRef.current,
                start: () =>
                  masterTl.scrollTrigger
                    ? masterTl.scrollTrigger.end
                    : "bottom top",
                end: () =>
                  masterTl.scrollTrigger
                    ? masterTl.scrollTrigger.end + getTargetDeltaY()
                    : "+=700",
                scrub: true,
                invalidateOnRefresh: true,
                refreshPriority: 1,
              },
            });

            toFungsiTl
              .fromTo(
                mapCarryRef.current,
                { y: 0, force3D: true },
                {
                  y: () => getTargetDeltaY() - getInitialCenterMapY(),
                  force3D: true,
                  ease: "none",
                  immediateRender: false,
                },
                0
              )
              .fromTo(
                mapCarryRef.current,
                { x: 0, force3D: true },
                {
                  x: () => -getShiftMapX(),
                  force3D: true,
                  ease: "sine.inOut",
                  immediateRender: false,
                },
                0
              )
              .fromTo(
                mapInnerScaleRef.current,
                { scale: 1, force3D: true },
                {
                  scale: getTargetScale,
                  force3D: true,
                  ease: "sine.inOut",
                  immediateRender: false,
                },
                0
              );
          }
        }
      );

      return () => {
        mm.revert();
      };
    },
    {
      scope: stageRootRef,
      dependencies: [scrollVersion],
      revertOnUpdate: true,
    }
  );

  return (
    <div ref={stageRootRef} className="relative w-full">
      {/* Anchor target di luar elemen yang di-pin agar klik #tentang selalu akurat */}
      <div
        id="tentang"
        className="absolute top-0 left-0 w-1 h-1 pointer-events-none"
        aria-hidden="true"
      />

      {/* CATATAN: Jangan pasang transform-gpu / will-change-transform pada elemen pin (containerRef) */}
      <section
        ref={containerRef}
        className="relative w-full h-svh min-h-svh bg-transparent overflow-visible selection:bg-primary selection:text-black z-20 pointer-events-none"
      >
        {/* Stage View Container (Always centered vertically in viewport) */}
        <div className="relative z-10 w-full h-svh flex items-center justify-center px-5 sm:px-7 md:px-10 lg:px-14 xl:px-16">
          {/* Photo 1: Left / Top-Left (umkm-seblak.jpg) */}
          <div
            ref={photoLeftEntryRef}
            className="absolute left-5 sm:left-8 md:left-14 lg:left-20 top-16 sm:top-20 md:top-24 z-10 hidden sm:block sm:will-change-transform select-none pointer-events-none"
          >
            <div
              ref={photoLeftRef}
              className="w-32 h-42 sm:w-36 sm:h-46 md:w-40 md:h-50 lg:w-44 lg:h-54 rounded-2xl overflow-hidden shadow-xl border-2 border-white/90 bg-white"
            >
              <div className="relative w-full h-full">
                <Image
                  src="/img/umkm/umkm-seblak.jpg"
                  alt="UMKM Kuliner Kota Bogor"
                  fill
                  sizes="(max-width: 768px) 144px, 176px"
                  className="object-cover"
                />
                <div className="absolute bottom-2 left-2 right-2 bg-black/85 text-white text-[10.5px] sm:text-[11px] font-semibold px-2 py-1 rounded-lg text-center shadow">
                  Kuliner Kreatif
                </div>
              </div>
            </div>
          </div>

          {/* Photo 2: Right / Bottom-Right (umkm-konter.jpg) */}
          <div
            ref={photoRightEntryRef}
            className="absolute right-5 sm:right-8 md:right-14 lg:right-20 bottom-10 sm:bottom-12 md:bottom-14 z-10 hidden sm:block sm:will-change-transform select-none pointer-events-none"
          >
            <div
              ref={photoRightRef}
              className="w-32 h-42 sm:w-36 sm:h-46 md:w-40 md:h-50 lg:w-44 lg:h-54 rounded-2xl overflow-hidden shadow-xl border-2 border-white/90 bg-white"
            >
              <div className="relative w-full h-full">
                <Image
                  src="/img/umkm/umkm-konter.jpg"
                  alt="UMKM Jasa & Retail Kota Bogor"
                  fill
                  sizes="(max-width: 768px) 144px, 176px"
                  className="object-cover"
                />
                <div className="absolute bottom-2 left-2 right-2 bg-black/85 text-white text-[10.5px] sm:text-[11px] font-semibold px-2 py-1 rounded-lg text-center shadow">
                  Jasa &amp; Perdagangan
                </div>
              </div>
            </div>
          </div>

          {/* Main Center Story Frame */}
          <div className="relative w-full max-w-[1200px] mx-auto flex items-center justify-center min-h-[360px] sm:min-h-[280px] md:min-h-[280px] lg:min-h-[320px]">
            {/* Red Background Box */}
            <div
              ref={redBgRef}
              data-collide="true"
              style={{ willChange: "transform, opacity" }}
              className="absolute left-1/2 top-1/2 z-10 w-[92%] sm:w-[92%] md:w-full max-w-[330px] sm:max-w-[560px] md:max-w-[680px] lg:max-w-[920px] xl:max-w-[1040px] 2xl:max-w-[1120px] h-[362px] sm:h-[250px] md:h-[250px] lg:h-[270px] xl:h-[285px] rounded-2xl sm:rounded-3xl bg-secondary shadow-xl pointer-events-none border border-white/10 opacity-0"
            />

            {/* Unified Story Text Element (GPU-only opacity crossfade merah -> putih) */}
            <div
              ref={storyTextEntryRef}
              style={{ willChange: "transform, opacity" }}
              className="absolute left-1/2 top-1/2 z-20 w-full max-w-[250px] sm:max-w-[290px] md:max-w-[330px] lg:max-w-[440px] xl:max-w-[500px] px-2 text-left select-none pointer-events-none"
            >
              <div
                ref={storyTextShiftRef}
                className="relative w-full sm:will-change-transform"
              >
                {/* Layer Merah (Tahap 2 -> 3) */}
                <div
                  ref={storyTextRedRef}
                  data-collide="true"
                  className="relative w-full text-secondary"
                >
                  <h2 className="font-extrabold text-[17px] sm:text-[19px] md:text-[21px] lg:text-[24px] xl:text-[26px] text-inherit leading-[1.18] sm:leading-[1.2] tracking-tight mb-1.5 sm:mb-2.5">
                    Tentang RINTIK
                  </h2>
                  <p className="font-bold text-[11.5px] sm:text-[12.5px] md:text-[13px] lg:text-[14.5px] xl:text-[15.5px] text-inherit leading-[1.58] sm:leading-[1.6] tracking-tight opacity-95">
                    RINTIK (Ruang Informasi Titik Industri Kreatif) adalah platform Web
                    GIS yang memetakan persebaran UMKM di Kota Bogor, bertujuan untuk
                    memudahkan masyarakat menemukan industri kreatif lokal sekaligus
                    membantu pelaku usaha meneliti kondisi spasial calon lokasi bisnis
                    melalui analisis geospasial yang praktis dan terukur.
                  </p>
                </div>

                {/* Layer Putih (Tahap 4 di atas kartu merah, GPU opacity only) */}
                <div
                  ref={storyTextWhiteRef}
                  aria-hidden="true"
                  className="absolute inset-0 w-full text-white opacity-0"
                >
                  <h2 className="font-extrabold text-[17px] sm:text-[19px] md:text-[21px] lg:text-[24px] xl:text-[26px] text-inherit leading-[1.18] sm:leading-[1.2] tracking-tight mb-1.5 sm:mb-2.5">
                    Tentang RINTIK
                  </h2>
                  <p className="font-bold text-[11.5px] sm:text-[12.5px] md:text-[13px] lg:text-[14.5px] xl:text-[15.5px] text-inherit leading-[1.58] sm:leading-[1.6] tracking-tight opacity-95">
                    RINTIK (Ruang Informasi Titik Industri Kreatif) adalah platform Web
                    GIS yang memetakan persebaran UMKM di Kota Bogor, bertujuan untuk
                    memudahkan masyarakat menemukan industri kreatif lokal sekaligus
                    membantu pelaku usaha meneliti kondisi spasial calon lokasi bisnis
                    melalui analisis geospasial yang praktis dan terukur.
                  </p>
                </div>
              </div>
            </div>

            {/* Outer Carry Wrapper: diam selama Story, lalu meluncur ke #fungsi pada desktop */}
            <div
              ref={mapCarryRef}
              className="absolute inset-0 z-30 lg:will-change-transform pointer-events-none select-none"
            >
              {/* Entry Parallax Wrapper */}
              <div
                ref={mapEntryRef}
                data-yellow-map="true"
                style={{ willChange: "transform" }}
                className="absolute left-1/2 top-1/2 z-30 w-[210px] h-[210px] sm:w-[190px] sm:h-[190px] md:w-[220px] md:h-[220px] lg:w-[275px] lg:h-[275px] xl:w-[310px] xl:h-[310px] 2xl:w-[330px] 2xl:h-[330px] pointer-events-none select-none"
              >
                {/* Master Pin Shift Wrapper */}
                <div
                  ref={mapShiftRef}
                  className="relative w-full h-full sm:will-change-transform"
                >
                  {/* Scale Transfer Wrapper */}
                  <div
                    ref={mapInnerScaleRef}
                    className="relative w-full h-full"
                  >
                    <Image
                      src="/img/map+location.png"
                      alt="Peta Kuning Kota Bogor dengan Titik Lokasi UMKM"
                      fill
                      loading="eager"
                      decoding="async"
                      sizes="(max-width: 640px) 210px, (max-width: 768px) 190px, (max-width: 1024px) 220px, 330px"
                      className="object-contain"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
