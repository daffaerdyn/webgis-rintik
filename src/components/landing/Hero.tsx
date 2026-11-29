"use client";

import { useState, useEffect, useRef } from "react";
import Image, { getImageProps } from "next/image";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useSafeReducedMotion } from "./useSafeReducedMotion";
import { useScrollVersion } from "./SmoothScroll";
import {
  saveLandingReturnPosition,
  scrollToLandingSection,
} from "./scrollNavigation";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface CarouselSlide {
  desktopSrc: string;
  mobileSrc: string;
  alt: string;
}

// Paired Desktop (>= 1024px) & Mobile/Tablet (< 1024px) photography rendered via <picture>
// so each device downloads ONLY its own art-directed asset (never both).
const CAROUSEL_SLIDES: CarouselSlide[] = [
  {
    desktopSrc: "/img/umkm/carousel/carousel1.jpg",
    mobileSrc: "/img/umkm/carousel/MT_carousel1.jpg",
    alt: "UMKM Industri Kreatif Kota Bogor - Slide 1",
  },
  {
    desktopSrc: "/img/umkm/carousel/carousel2.jpg",
    mobileSrc: "/img/umkm/carousel/MT_carousel2.jpg",
    alt: "UMKM Industri Kreatif Kota Bogor - Slide 2",
  },
  {
    desktopSrc: "/img/umkm/carousel/carousel3.jpg",
    mobileSrc: "/img/umkm/carousel/MT_carousel3.jpg",
    alt: "UMKM Industri Kreatif Kota Bogor - Slide 3",
  },
  {
    desktopSrc: "/img/umkm/carousel/carousel4.jpg",
    mobileSrc: "/img/umkm/carousel/MT_carousel4.jpg",
    alt: "UMKM Industri Kreatif Kota Bogor - Slide 4",
  },
  {
    desktopSrc: "/img/umkm/carousel/carousel5.jpg",
    mobileSrc: "/img/umkm/carousel/MT_carousel5.jpg",
    alt: "UMKM Industri Kreatif Kota Bogor - Slide 5",
  },
];

function HeroSlideImage({
  slide,
  isFirst,
}: {
  slide: CarouselSlide;
  isFirst: boolean;
}) {
  const common = {
    alt: slide.alt,
    fill: true,
    sizes: "100vw",
    quality: 78,
    priority: isFirst,
  };

  const {
    props: { srcSet: desktopSrcSet },
  } = getImageProps({
    ...common,
    src: slide.desktopSrc,
  });

  const {
    props: { ...mobileProps },
  } = getImageProps({
    ...common,
    src: slide.mobileSrc,
  });

  return (
    <picture className="block w-full h-full">
      <source media="(min-width: 1024px)" srcSet={desktopSrcSet} sizes="100vw" />
      <img
        {...mobileProps}
        alt={slide.alt}
        decoding={isFirst ? "sync" : "async"}
        className="w-full h-full object-cover object-center"
      />
    </picture>
  );
}

interface HeroProps {
  onToggleMenu?: () => void;
  isMenuOpen?: boolean;
}

export function Hero({}: HeroProps = {}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const scrollVersion = useScrollVersion();
  const [slideState, setSlideState] = useState({ current: 0, prev: -1 });
  const [isHeroVisible, setIsHeroVisible] = useState(true);
  const heroRef = useRef<HTMLElement>(null);
  const bgParallaxRef = useRef<HTMLDivElement>(null);
  const bodyParallaxRef = useRef<HTMLElement>(null);

  // Track Hero visibility to pause background carousel timer & CSS bounce when scrolled away
  useEffect(() => {
    const el = heroRef.current;
    if (typeof window === "undefined" || !el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsHeroVisible(entry.isIntersecting);
      },
      { threshold: 0.01 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Auto-play carousel ONLY while Hero is visible
  useEffect(() => {
    if (!isHeroVisible) return;

    const timer = window.setInterval(() => {
      setSlideState((s) => ({
        prev: s.current,
        current: (s.current + 1) % CAROUSEL_SLIDES.length,
      }));
    }, 4500);

    return () => window.clearInterval(timer);
  }, [isHeroVisible]);

  // Multi-layer Hero scroll parallax (100% GPU transform & opacity, native 1:1 scrub)
  useGSAP(
    () => {
      if (!scrollVersion || !heroRef.current) return;

      if (bgParallaxRef.current) {
        gsap.fromTo(
          bgParallaxRef.current,
          { yPercent: -5, force3D: true },
          {
            yPercent: 10,
            force3D: true,
            ease: "none",
            scrollTrigger: {
              trigger: heroRef.current,
              start: "top top",
              end: "bottom top",
              scrub: true,
              invalidateOnRefresh: true,
              refreshPriority: 4,
            },
          }
        );
      }

      if (bodyParallaxRef.current) {
        gsap.fromTo(
          bodyParallaxRef.current,
          { y: 0, opacity: 1, force3D: true },
          {
            y: -24,
            opacity: 0.85,
            force3D: true,
            ease: "none",
            scrollTrigger: {
              trigger: heroRef.current,
              start: "top top",
              end: "bottom top",
              scrub: true,
              invalidateOnRefresh: true,
              refreshPriority: 4,
            },
          }
        );
      }
    },
    {
      scope: heroRef,
      dependencies: [scrollVersion],
      revertOnUpdate: true,
    }
  );

  const handleScrollDown = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    scrollToLandingSection("tentang");
  };

  return (
    <section
      ref={heroRef}
      id="beranda"
      className="relative z-30 min-h-svh w-full flex flex-col justify-between px-5 sm:px-7 md:px-10 lg:px-14 xl:px-16 py-3 sm:py-4 md:py-5 overflow-hidden bg-black text-left"
    >
      {/* Background Carousel: mounts ONLY active & outgoing slides (max 2 GPU layers instead of 10) */}
      <div className="absolute inset-0 z-0 pointer-events-none overflow-hidden">
        <div
          ref={bgParallaxRef}
          style={{ willChange: "transform" }}
          className="absolute -inset-y-[10%] inset-x-0"
        >
          {CAROUSEL_SLIDES.map((slide, idx) => {
            const isCurrent = idx === slideState.current;
            const isPrev = idx === slideState.prev;
            if (!isCurrent && !isPrev) return null;

            return (
              <div
                key={slide.desktopSrc}
                className={`absolute inset-0 transition-opacity duration-1000 ease-in-out ${
                  isCurrent ? "opacity-100 z-10" : "opacity-0 z-0"
                }`}
              >
                <HeroSlideImage slide={slide} isFirst={idx === 0} />
              </div>
            );
          })}
        </div>

        {/* Soft Vignette Overlay */}
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-black/50" />
        <div className="absolute inset-0 bg-black/20" />
      </div>

      {/* Top Spacer Row (Logo & Navigation Toggle are fixed persistently by Navbar at z-[60]) */}
      <div
        className="relative z-20 w-full h-12 sm:h-14 md:h-16 shrink-0 pointer-events-none"
        aria-hidden="true"
      />

      {/* Hero Bottom Body */}
      <main
        ref={bodyParallaxRef}
        style={{ willChange: "transform, opacity" }}
        className="relative z-10 w-full max-w-[1200px] mx-auto pb-2 sm:pb-3 md:pb-4 pt-4 sm:pt-6 md:pt-8 flex flex-col items-start text-left mt-auto"
      >
        {/* Outline Peta Kota Bogor */}
        <div className="mb-2 sm:mb-2.5 lg:mb-3 select-none pointer-events-none">
          <Image
            src="/img/map-outline.png"
            alt="Outline Peta Wilayah Kota Bogor"
            width={64}
            height={78}
            priority
            className="w-10 sm:w-12 md:w-13 lg:w-14 xl:w-15 h-auto object-contain drop-shadow-md"
          />
        </div>

        {/* Title */}
        <h1 className="text-[clamp(1.375rem,2.45vw,2rem)] font-bold text-white tracking-tight leading-[1.18] mb-2 sm:mb-2.5 md:mb-3 text-left max-w-none w-full drop-shadow-md break-words min-w-0">
          Pemetaan &amp; Analisis Spasial Industri Kreatif Kota Bogor
        </h1>

        {/* Subtitle Description */}
        <p className="text-[0.875rem] sm:text-[0.9375rem] xl:text-base text-white/90 sm:text-white/95 max-w-lg md:max-w-xl lg:max-w-[560px] mb-4 sm:mb-5 md:mb-6 leading-[1.55] font-normal text-left drop-shadow">
          Temukan UMKM kreatif lokal terdekat atau lakukan riset calon lokasi usaha berbasis data spasial secara praktis
        </p>

        {/* Dual Call-To-Action Buttons */}
        <div className="flex flex-row items-center gap-2.5 sm:gap-3.5 w-full sm:w-auto">
          {/* Primary CTA: Solid Orange Button "Riset Lokasi Usaha" */}
          <Link
            href="/map/calon-usaha"
            onClick={() => saveLandingReturnPosition("beranda")}
            className="group relative flex-1 sm:flex-initial inline-flex items-center justify-center min-h-[40px] sm:min-h-[42px] px-4 sm:px-5.5 py-2 sm:py-2.5 rounded-lg bg-brand-orange hover:bg-brand-orange-hover text-black font-semibold text-xs sm:text-[13.5px] lg:text-sm border border-brand-orange hover:border-brand-orange-hover shadow-cta-orange hover:shadow-cta-orange-hover hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-[transform,box-shadow,background-color,border-color] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring motion-reduce:transition-none motion-reduce:hover:transform-none text-center"
          >
            <span>Riset Lokasi Usaha</span>
          </Link>

          {/* Secondary CTA: Crisp translucent Outline Orange Button (zero GPU backdrop-blur) */}
          <Link
            href="/map/pengunjung"
            onClick={() => saveLandingReturnPosition("beranda")}
            className="group relative flex-1 sm:flex-initial inline-flex items-center justify-center min-h-[40px] sm:min-h-[42px] px-4 sm:px-5.5 py-2 sm:py-2.5 rounded-lg bg-black/65 hover:bg-brand-orange text-white hover:text-black font-semibold text-xs sm:text-[13.5px] lg:text-sm border-2 border-brand-orange shadow-md hover:shadow-cta-orange-hover hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-[transform,box-shadow,background-color,color,border-color] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white motion-reduce:transition-none motion-reduce:hover:transform-none text-center"
          >
            <span>Jelajahi UMKM</span>
          </Link>
        </div>
      </main>

      {/* Bottom Scroll Indicator: pure GPU CSS bounce paused when Hero is offscreen */}
      <footer className="relative z-10 w-full flex justify-center pb-1 pt-1 sm:pb-2 sm:pt-2 shrink-0">
        <a
          href="#tentang"
          onClick={handleScrollDown}
          aria-label="Scroll menuju bagian Tentang Kami"
          style={{
            animationPlayState:
              isHeroVisible && !prefersReducedMotion ? "running" : "paused",
          }}
          className="animate-scroll-bounce inline-flex flex-col items-center gap-0.5 text-white/90 hover:text-white transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-primary drop-shadow cursor-pointer select-none min-h-[38px] min-w-[44px] justify-center"
        >
          <span className="text-[11px] font-medium tracking-wide">Scroll</span>
          <ChevronDown className="w-4 h-4 text-white/90" />
        </a>
      </footer>
    </section>
  );
}
