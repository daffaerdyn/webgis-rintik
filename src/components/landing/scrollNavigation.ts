"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother);
}

/** Progress inside `story-master` where the red "Tentang RINTIK" stage (SS4) is settled. */
const STORY_SETTLED_PROGRESS = 0.94;

/**
 * Scrolls smoothly to a landing page section.
 * For `"tentang"`, targets the settled red card state (SS4) inside `story-master`.
 */
export function scrollToLandingSection(targetId: string): void {
  const smoother = ScrollSmoother.get();
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth";

  if (targetId === "beranda") {
    if (smoother) {
      smoother.scrollTo(0, !prefersReducedMotion);
    } else {
      window.scrollTo({ top: 0, behavior });
    }
    return;
  }

  if (targetId === "tentang") {
    const storySt = ScrollTrigger.getById("story-master");
    if (storySt) {
      const settledY = Math.round(
        storySt.start + (storySt.end - storySt.start) * STORY_SETTLED_PROGRESS
      );
      if (smoother) {
        smoother.scrollTo(settledY, !prefersReducedMotion);
      } else {
        window.scrollTo({ top: settledY, behavior });
      }
      return;
    }
  }

  const elem = document.getElementById(targetId);
  if (!elem) return;

  if (smoother) {
    smoother.scrollTo(elem, !prefersReducedMotion, "top top");
  } else {
    elem.scrollIntoView({ behavior });
  }
}
