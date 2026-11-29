"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";
import { useGSAP } from "@gsap/react";
import {
  applyImmediateLandingScroll,
  clearLandingReturnState,
  getLandingSectionScrollY,
  peekLandingRestorePlan,
} from "./scrollNavigation";

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother, useGSAP);
  ScrollTrigger.config({
    ignoreMobileResize: true,
    limitCallbacks: true,
  });
}

const LandingScrollContext = createContext<number>(0);

/**
 * Returns a positive revision number once `SmoothScroll` has initialized
 * ScrollSmoother momentum & ScrollTrigger coordination.
 */
export function useScrollVersion(): number {
  return useContext(LandingScrollContext);
}

interface SmoothScrollProps {
  children: ReactNode;
  isMenuOpen?: boolean;
}

export function SmoothScroll({
  children,
  isMenuOpen = false,
}: SmoothScrollProps) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const smootherRef = useRef<ScrollSmoother | null>(null);
  const restoreCurtainRef = useRef<HTMLDivElement>(null);
  const restoringRef = useRef(false);
  const [scrollVersion, setScrollVersion] = useState(0);

  // Cover frame 0 synchronously before browser paint when returning to a non-zero landing position
  // so Hero never flashes briefly at scrollY = 0.
  useIsomorphicLayoutEffect(() => {
    const plan = peekLandingRestorePlan();
    const curtain = restoreCurtainRef.current;
    if (!curtain) return;

    if (plan.shouldCurtain) {
      restoringRef.current = true;
      curtain.style.transition = "none";
      curtain.style.visibility = "visible";
      curtain.style.opacity = "1";
    } else {
      restoringRef.current = false;
      curtain.style.visibility = "hidden";
      curtain.style.opacity = "0";
    }
  }, []);

  useGSAP(
    () => {
      if (
        typeof window === "undefined" ||
        !wrapperRef.current ||
        !contentRef.current
      ) {
        return;
      }

      let isDisposed = false;
      let refreshRaf = 0;

      const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      const isTouchOnly = ScrollTrigger.isTouch === 1;
      const scrollFrameEvent = new Event("rintik:scroll-frame");

      const initSmoother = () => {
        smootherRef.current?.kill();
        smootherRef.current = null;

        if (motionQuery.matches) {
          return;
        }

        // Weighted ScrollSmoother configuration:
        // - `speed < 1` gently holds back wheel/swipe travel so choreography isn't rushed
        // - `smooth` & `smoothTouch` interpolate all motion onto the same GSAP ticker as ScrollTrigger
        smootherRef.current = ScrollSmoother.create({
          wrapper: wrapperRef.current!,
          content: contentRef.current!,
          smooth: 1.5,
          smoothTouch: 0.95,
          speed: isTouchOnly ? 0.68 : 0.63,
          ease: "expo.out",
          ignoreMobileResize: true,
          effects: false,
          onUpdate: () => {
            window.dispatchEvent(scrollFrameEvent);
          },
          onStop: () => {
            window.dispatchEvent(scrollFrameEvent);
          },
        });
      };

      initSmoother();

      // Coalesce font-load and loader-dismiss refreshes into a single rAF pass
      const scheduleRefresh = () => {
        if (isDisposed || restoringRef.current || refreshRaf) return;
        refreshRaf = window.requestAnimationFrame(() => {
          refreshRaf = 0;
          if (isDisposed || restoringRef.current) return;
          ScrollTrigger.refresh();
          window.dispatchEvent(new Event("rintik:scroll-update"));
        });
      };

      const handleReducedMotionChange = () => {
        initSmoother();
        scheduleRefresh();
      };

      if (typeof motionQuery.addEventListener === "function") {
        motionQuery.addEventListener("change", handleReducedMotionChange);
      }

      window.addEventListener("rintik:loader-dismissed", scheduleRefresh);

      if (typeof document !== "undefined" && document.fonts?.ready) {
        document.fonts.ready.then(scheduleRefresh).catch(() => {});
      }

      // Signal immediately after ScrollSmoother sets ScrollTrigger.defaults({ scroller })
      queueMicrotask(() => {
        if (!isDisposed) {
          setScrollVersion((v) => v + 1);
        }
      });

      return () => {
        isDisposed = true;
        if (refreshRaf) window.cancelAnimationFrame(refreshRaf);
        if (typeof motionQuery.removeEventListener === "function") {
          motionQuery.removeEventListener("change", handleReducedMotionChange);
        }
        window.removeEventListener("rintik:loader-dismissed", scheduleRefresh);
        smootherRef.current?.kill();
        smootherRef.current = null;
      };
    },
    { scope: wrapperRef }
  );

  // Pause background scroll while the full-width navigation drawer is open
  useEffect(() => {
    const smoother = smootherRef.current;
    if (!smoother) return;
    if (smoother.paused() !== isMenuOpen) {
      smoother.paused(isMenuOpen);
    }
  }, [isMenuOpen]);

  // Restore exact saved scroll offset (or fallback section) behind the opaque cream curtain,
  // waiting until fonts and all child ScrollTriggers have settled so nothing shifts afterward.
  useEffect(() => {
    if (!scrollVersion || typeof window === "undefined") return;

    const plan = peekLandingRestorePlan();
    const curtain = restoreCurtainRef.current;

    let isCancelled = false;
    let raf1 = 0;
    let raf2 = 0;
    let raf3 = 0;
    let fadeTimer = 0;

    const revealCurtain = () => {
      restoringRef.current = false;
      if (!curtain) return;
      const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
      ).matches;
      if (reducedMotion || curtain.style.visibility !== "visible") {
        curtain.style.transition = "none";
        curtain.style.opacity = "0";
        curtain.style.visibility = "hidden";
        return;
      }
      curtain.style.transition = "opacity 140ms ease-out";
      void curtain.offsetWidth;
      curtain.style.opacity = "0";
      fadeTimer = window.setTimeout(() => {
        if (!curtain) return;
        curtain.style.visibility = "hidden";
      }, 150);
    };

    if (!plan.section) {
      // Ensure ScrollSmoother recalculates full height after all child pins mount
      raf1 = window.requestAnimationFrame(() => {
        if (isCancelled) return;
        ScrollTrigger.refresh();
        window.dispatchEvent(new Event("rintik:scroll-update"));
        revealCurtain();
      });
      return () => {
        isCancelled = true;
        window.cancelAnimationFrame(raf1);
        window.clearTimeout(fadeTimer);
      };
    }

    const restore = async () => {
      if (document.fonts?.ready) {
        try {
          await document.fonts.ready;
        } catch {
          // Ignore font readiness errors.
        }
      }
      if (isCancelled) return;

      raf1 = window.requestAnimationFrame(() => {
        raf2 = window.requestAnimationFrame(() => {
          if (isCancelled) return;

          // Ensure all pin triggers (Story + StepsFooter) measure at resting positions cleanly
          ScrollTrigger.refresh(true);

          const fallbackY = getLandingSectionScrollY(plan.section!);
          const targetY =
            plan.exactScrollY !== null ? plan.exactScrollY : (fallbackY ?? 0);
          const appliedY = applyImmediateLandingScroll(targetY);

          raf3 = window.requestAnimationFrame(() => {
            if (isCancelled) return;

            const currentY =
              ScrollSmoother.get()?.scrollTop() ?? window.scrollY;
            if (Math.abs(currentY - appliedY) > 0.5) {
              applyImmediateLandingScroll(appliedY);
            }

            if (window.location.search.includes("section=")) {
              window.history.replaceState(null, "", "/");
            }
            clearLandingReturnState();
            window.dispatchEvent(new Event("rintik:scroll-update"));
            revealCurtain();
          });
        });
      });
    };

    void restore();

    return () => {
      isCancelled = true;
      restoringRef.current = false;
      window.cancelAnimationFrame(raf1);
      window.cancelAnimationFrame(raf2);
      window.cancelAnimationFrame(raf3);
      window.clearTimeout(fadeTimer);
    };
  }, [scrollVersion]);

  return (
    <LandingScrollContext.Provider value={scrollVersion}>
      {/* Opaque cream anti-flash curtain covering frame 0 during section/position restore */}
      <div
        ref={restoreCurtainRef}
        id="landing-restore-curtain"
        aria-hidden="true"
        className="fixed inset-0 z-[95] bg-bg-cream pointer-events-none opacity-0 invisible"
      />
      <div
        id="smooth-wrapper"
        ref={wrapperRef}
        className="relative z-10 w-full bg-transparent"
      >
        <div
          id="smooth-content"
          ref={contentRef}
          className="w-full bg-transparent"
        >
          {children}
        </div>
      </div>
    </LandingScrollContext.Provider>
  );
}
