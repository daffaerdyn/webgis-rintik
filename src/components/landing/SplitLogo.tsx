"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  getLandingContentScrollY,
  scrollToLandingSection,
} from "./scrollNavigation";

interface SplitLogoProps {
  isMenuOpen?: boolean;
  onLogoClick?: () => void;
  className?: string;
}

interface SimpleRect {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

function isRectOverlapping(r1: SimpleRect, r2: DOMRect): boolean {
  return !(
    r2.bottom <= r1.top ||
    r2.top >= r1.bottom ||
    r2.right <= r1.left ||
    r2.left >= r1.right
  );
}

const COLLISION_FILTER = "drop-shadow(0 1px 2px rgba(0, 0, 0, 0.78))";

/**
 * Zero-re-render adaptive split-color RINTIK logo.
 * Mutates white/red layer styles directly via DOM refs inside a coalesced rAF
 * and caches fixed header/hero geometry so scrolling triggers zero React renders
 * and zero querySelectorAll() scans per frame.
 */
export function SplitLogo({
  isMenuOpen = false,
  onLogoClick,
  className = "w-28 sm:w-32 md:w-36",
}: SplitLogoProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const whiteLayerRef = useRef<HTMLDivElement>(null);
  const redLayerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let rafId = 0;
    let heroEl: HTMLElement | null = null;
    let heroHeight = 0;
    let logoRect: SimpleRect | null = null;
    let collideEls: HTMLElement[] = [];

    let lastMode: "all-white" | "all-red" | "split" | null = null;
    let lastSplitY: number | null = null;
    let lastCollision: boolean | null = null;
    let lastCollisionScrollY = Number.NEGATIVE_INFINITY;
    let forceCollisionCheck = true;

    const applyVisualState = (
      mode: "all-white" | "all-red" | "split",
      splitY: number | null,
      hasCollision: boolean
    ) => {
      if (
        mode === lastMode &&
        splitY === lastSplitY &&
        hasCollision === lastCollision
      ) {
        return;
      }

      lastMode = mode;
      lastSplitY = splitY;
      lastCollision = hasCollision;

      const whiteEl = whiteLayerRef.current;
      const redEl = redLayerRef.current;
      if (!whiteEl || !redEl) return;

      if (mode === "all-red") {
        whiteEl.style.clipPath = "inset(0 0 100% 0)";
        whiteEl.style.opacity = "0";
        whiteEl.style.filter = "";
        redEl.style.clipPath = "none";
        redEl.style.opacity = "1";
      } else if (mode === "all-white") {
        whiteEl.style.clipPath = "none";
        whiteEl.style.opacity = "1";
        whiteEl.style.filter = hasCollision ? COLLISION_FILTER : "";
        redEl.style.clipPath = "inset(100% 0 0 0)";
        redEl.style.opacity = "0";
      } else if (mode === "split" && splitY !== null) {
        whiteEl.style.clipPath = `inset(0 0 calc(100% - ${splitY}px) 0)`;
        whiteEl.style.opacity = "1";
        whiteEl.style.filter = "";
        redEl.style.clipPath = `inset(${splitY}px 0 0 0)`;
        redEl.style.opacity = "1";
      }
    };

    const refreshGeometryCache = () => {
      const container = containerRef.current;
      if (container) {
        const r = container.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          logoRect = {
            top: r.top,
            bottom: r.bottom,
            left: r.left,
            right: r.right,
          };
        }
      }

      heroEl = document.getElementById("beranda");
      heroHeight = heroEl ? heroEl.offsetHeight : 0;
      collideEls = Array.from(
        document.querySelectorAll<HTMLElement>("[data-collide='true']")
      );
      forceCollisionCheck = true;
    };

    const evaluateContrast = () => {
      rafId = 0;

      // 1. Menu drawer open -> bright primary yellow backdrop -> always Red logo
      if (isMenuOpen) {
        applyVisualState("all-red", null, false);
        return;
      }

      if (!logoRect) {
        refreshGeometryCache();
        if (!logoRect) return;
      }

      const visualScrollY = getLandingContentScrollY();

      // 2. Fast-path Hero seam check using cached heroHeight + visualScrollY (ZERO DOM reads!)
      if (heroHeight > 0) {
        const heroBottom = heroHeight - visualScrollY;
        if (heroBottom >= logoRect.bottom) {
          applyVisualState("all-white", null, false);
          return;
        }
        if (heroBottom > logoRect.top && heroBottom < logoRect.bottom) {
          const splitY = Math.round(heroBottom - logoRect.top);
          applyVisualState("split", splitY, false);
          return;
        }
      }

      // 3. Below Hero: throttle bounding rect scans to >= 4px scroll travel (zero layout thrash on micro-coast frames)
      if (
        !forceCollisionCheck &&
        lastMode !== "split" &&
        lastCollision !== null &&
        Math.abs(visualScrollY - lastCollisionScrollY) < 4
      ) {
        return;
      }
      forceCollisionCheck = false;
      lastCollisionScrollY = visualScrollY;

      let hasCollision = false;
      for (let i = 0; i < collideEls.length; i++) {
        const el = collideEls[i];
        if (
          el.style.display === "none" ||
          el.style.visibility === "hidden" ||
          (el.style.opacity !== "" && Number(el.style.opacity) < 0.15)
        ) {
          continue;
        }

        const elRect = el.getBoundingClientRect();
        if (elRect.width === 0 && elRect.height === 0) continue;

        if (isRectOverlapping(logoRect, elRect)) {
          hasCollision = true;
          break;
        }
      }

      if (hasCollision) {
        applyVisualState("all-white", null, true);
      } else {
        applyVisualState("all-red", null, false);
      }
    };

    const scheduleEvaluate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(evaluateContrast);
    };

    const onResizeOrLayout = () => {
      refreshGeometryCache();
      scheduleEvaluate();
    };

    refreshGeometryCache();
    evaluateContrast();

    window.addEventListener("rintik:scroll-frame", evaluateContrast, {
      passive: true,
    });
    window.addEventListener("scroll", scheduleEvaluate, { passive: true });
    window.addEventListener("rintik:scroll-update", onResizeOrLayout, {
      passive: true,
    });
    window.addEventListener("rintik:loader-dismissed", onResizeOrLayout, {
      passive: true,
    });
    window.addEventListener("resize", onResizeOrLayout, { passive: true });

    return () => {
      window.removeEventListener("rintik:scroll-frame", evaluateContrast);
      window.removeEventListener("scroll", scheduleEvaluate);
      window.removeEventListener("rintik:scroll-update", onResizeOrLayout);
      window.removeEventListener("rintik:loader-dismissed", onResizeOrLayout);
      window.removeEventListener("resize", onResizeOrLayout);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [isMenuOpen]);

  const handleLogoLinkClick = (e: React.MouseEvent<HTMLAnchorElement>) => {
    e.preventDefault();
    onLogoClick?.();
    scrollToLandingSection("beranda");
  };

  return (
    <div
      ref={containerRef}
      className={`relative h-auto flex items-center select-none pointer-events-auto ${className}`}
    >
      <Link
        href="#beranda"
        onClick={handleLogoLinkClick}
        aria-label="Logo RINTIK - Kembali ke Beranda"
        className="relative block w-full h-auto outline-none focus:outline-none focus-visible:outline-none select-none"
      >
        {/* Layer 1: White Logo (over Hero & dark/red collision elements) */}
        <div
          ref={whiteLayerRef}
          style={{
            clipPath: isMenuOpen ? "inset(0 0 100% 0)" : "none",
            opacity: isMenuOpen ? 0 : 1,
          }}
          className="relative w-full h-auto flex items-center transition-opacity duration-150"
        >
          <Image
            src="/img/LOGO/white.png"
            alt="Logo RINTIK Putih"
            width={218}
            height={54}
            priority
            className="w-full h-auto object-contain"
          />
        </div>

        {/* Layer 2: Red Logo (over cream & primary yellow backgrounds) */}
        <div
          ref={redLayerRef}
          style={{
            clipPath: isMenuOpen ? "none" : "inset(100% 0 0 0)",
            opacity: isMenuOpen ? 1 : 0,
          }}
          className="absolute inset-0 w-full h-auto flex items-center transition-opacity duration-150"
          aria-hidden="true"
        >
          <Image
            src="/img/LOGO/red.png"
            alt="Logo RINTIK Merah"
            width={218}
            height={54}
            priority
            className="w-full h-auto object-contain"
          />
        </div>
      </Link>
    </div>
  );
}
