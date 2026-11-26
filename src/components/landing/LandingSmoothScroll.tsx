"use client";

import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { useGSAP } from "@gsap/react";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother, useGSAP);
  ScrollTrigger.config({
    ignoreMobileResize: true,
  });
}

const LandingScrollContext = createContext<number>(0);

/**
 * Returns a positive revision number once `LandingSmoothScroll` has initialized
 * (either native scroll on touch devices or `ScrollSmoother` on desktop).
 * Child `ScrollTrigger` hooks depend on this so `ScrollSmoother` is always created first.
 */
export function useLandingScrollVersion(): number {
  return useContext(LandingScrollContext);
}

interface LandingSmoothScrollProps {
  children: ReactNode;
}

export function LandingSmoothScroll({ children }: LandingSmoothScrollProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [scrollVersion, setScrollVersion] = useState(0);

  useGSAP(
    () => {
      if (!wrapperRef.current || !contentRef.current) return;

      let isDisposed = false;

      const isTouchPrimary =
        ScrollTrigger.isTouch === 1 ||
        window.matchMedia("(hover: none) and (pointer: coarse)").matches;

      const onLoaderDismissed = () => {
        if (!isDisposed) {
          ScrollTrigger.refresh();
          window.dispatchEvent(new Event("rintik:scroll-update"));
        }
      };

      window.addEventListener("rintik:loader-dismissed", onLoaderDismissed);

      if (typeof document !== "undefined" && document.fonts?.ready) {
        document.fonts.ready.then(() => {
          if (!isDisposed) {
            ScrollTrigger.refresh();
            window.dispatchEvent(new Event("rintik:scroll-update"));
          }
        });
      }

      // On touch phones/tablets, avoid ScrollSmoother's scrollerProxy (which forces
      // pinType: "transform" and triggers ResizeObserver refreshes on mobile scroll).
      // Native window scroll lets pinned ScrollTriggers use compositor-locked position: fixed.
      if (isTouchPrimary) {
        let rafPending = false;
        const onNativeScroll = () => {
          if (rafPending) return;
          rafPending = true;
          window.requestAnimationFrame(() => {
            rafPending = false;
            if (!isDisposed) {
              window.dispatchEvent(new Event("rintik:scroll-update"));
            }
          });
        };

        window.addEventListener("scroll", onNativeScroll, { passive: true });
        queueMicrotask(() => {
          if (!isDisposed) {
            setScrollVersion((v) => v + 1);
          }
        });

        return () => {
          isDisposed = true;
          window.removeEventListener("scroll", onNativeScroll);
          window.removeEventListener("rintik:loader-dismissed", onLoaderDismissed);
        };
      }

      const smoother = ScrollSmoother.create({
        wrapper: wrapperRef.current,
        content: contentRef.current,
        smooth: 1.05,
        smoothTouch: false,
        effects: true,
        ignoreMobileResize: true,
        onUpdate: () => {
          window.dispatchEvent(new Event("rintik:scroll-update"));
        },
      });

      queueMicrotask(() => {
        if (!isDisposed) {
          setScrollVersion((v) => v + 1);
        }
      });

      return () => {
        isDisposed = true;
        window.removeEventListener("rintik:loader-dismissed", onLoaderDismissed);
        smoother.kill();
      };
    },
    { scope: wrapperRef }
  );

  return (
    <LandingScrollContext.Provider value={scrollVersion}>
      <div id="smooth-wrapper" ref={wrapperRef} className="z-10">
        <div id="smooth-content" ref={contentRef} className="bg-transparent">
          {children}
        </div>
      </div>
    </LandingScrollContext.Provider>
  );
}
