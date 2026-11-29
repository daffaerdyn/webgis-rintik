"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { Story } from "./Story";
import { Features } from "./Features";
import { KecamatanChart } from "./KecamatanChart";
import { usePortalTarget } from "./usePortalTarget";
import { useScrollVersion } from "./SmoothScroll";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, useGSAP);
}

interface StoryWrapperProps {
  backdropHost?: HTMLElement | null;
}

export function StoryWrapper({
  backdropHost: providedBackdropHost,
}: StoryWrapperProps = {}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const sphereRef = useRef<HTMLDivElement>(null);
  const scrollVersion = useScrollVersion();
  const fallbackBackdropHost = usePortalTarget(
    "landing-fixed-backdrop",
    providedBackdropHost === undefined
  );
  const backdropHost =
    providedBackdropHost !== undefined
      ? providedBackdropHost
      : fallbackBackdropHost;

  useGSAP(
    () => {
      if (!scrollVersion || !backdropHost || !wrapperRef.current || !sphereRef.current) {
        return;
      }

      const sphereEl = sphereRef.current;

      // Keep offscreen fixed texture invisible (visibility: hidden) when outside Story -> Chart
      gsap.set(sphereEl, { autoAlpha: 0, y: 0, force3D: true });

      ScrollTrigger.create({
        trigger: wrapperRef.current,
        start: "top 90%",
        end: "bottom 15%",
        refreshPriority: 0,
        onRefresh: (self) => {
          gsap.set(sphereEl, { autoAlpha: self.isActive ? 0.2 : 0 });
        },
        onToggle: (self) => {
          gsap.to(sphereEl, {
            autoAlpha: self.isActive ? 0.2 : 0,
            duration: 0.35,
            ease: "power1.out",
            overwrite: "auto",
          });
        },
      });

      // Pure translateY parallax on tablet/desktop only (no scale resampling; zero mobile scrub overhead)
      const mm = gsap.matchMedia();
      mm.add("(min-width: 768px)", () => {
        gsap.fromTo(
          sphereEl,
          { y: 36, force3D: true },
          {
            y: -36,
            force3D: true,
            ease: "none",
            scrollTrigger: {
              trigger: wrapperRef.current,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
              invalidateOnRefresh: true,
              refreshPriority: 0,
            },
          }
        );
      });

      return () => mm.revert();
    },
    {
      scope: wrapperRef,
      dependencies: [backdropHost, scrollVersion],
      revertOnUpdate: true,
    }
  );

  const sphereBackdrop = (
    <div
      className="pointer-events-none select-none fixed top-[56%] -translate-y-1/2 right-0 translate-x-[40%] lg:translate-x-[42%] xl:translate-x-[44%] w-[520px] sm:w-[740px] md:w-[880px] lg:w-[1000px] xl:w-[1120px] 2xl:w-[1220px] aspect-square z-0"
      aria-hidden="true"
    >
      <div
        ref={sphereRef}
        className="relative w-full h-full opacity-0 invisible md:will-change-transform"
      >
        <Image
          src="/img/bg-landingpage.png"
          alt="Latar Belakang Peta RINTIK Kota Bogor"
          fill
          loading="eager"
          decoding="async"
          quality={72}
          sizes="(max-width: 768px) 520px, (max-width: 1280px) 1000px, 1220px"
          className="object-contain"
        />
      </div>
    </div>
  );

  return (
    <div ref={wrapperRef} className="relative w-full bg-transparent">
      {backdropHost ? createPortal(sphereBackdrop, backdropHost) : null}

      {/* 3 Section Bertaut di Layer Atas (z-10, latar transparan) */}
      <div className="relative z-10 w-full">
        <Story />
        <Features />
        <KecamatanChart />
      </div>
    </div>
  );
}
