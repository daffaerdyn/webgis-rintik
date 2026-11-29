"use client";

import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ScrollSmoother } from "gsap/ScrollSmoother";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger, ScrollSmoother);
}

/** Progress inside `story-master` where the red "Tentang RINTIK" stage (SS4) is settled. */
const STORY_SETTLED_PROGRESS = 0.94;

const VALID_RETURN_SECTIONS = new Set([
  "beranda",
  "tentang",
  "fungsi",
  "statistik",
  "langkah-riset",
]);

const RETURN_SCROLL_KEY = "rintik_landing_return_state_v1";
const RETURN_ARMED_KEY = "rintik_landing_return_armed_v1";
const VIEWPORT_TOLERANCE_PX = 24;

interface SavedLandingReturnState {
  section: string;
  scrollY: number;
  vw: number;
  vh: number;
}

export interface LandingRestorePlan {
  section: string | null;
  exactScrollY: number | null;
  shouldCurtain: boolean;
}

export function getValidReturnSection(raw: string | null): string | null {
  if (!raw) return null;
  return VALID_RETURN_SECTIONS.has(raw) ? raw : null;
}

/**
 * Returns the current visual scroll offset in content-space coordinates
 * (accounting for `ScrollSmoother` `speed` scaling when active).
 */
export function getLandingContentScrollY(): number {
  if (typeof window === "undefined") return 0;
  const smoother = ScrollSmoother.get();
  return smoother ? smoother.scrollTop() : window.scrollY;
}

function getMaxContentScrollY(): number {
  if (typeof window === "undefined") return 0;
  const smoother = ScrollSmoother.get();
  if (smoother) {
    const contentEl = smoother.content();
    if (contentEl) {
      return Math.max(0, contentEl.scrollHeight - window.innerHeight);
    }
  }
  return Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
}

/**
 * Records the exact content-space scroll position on the landing page before navigating to a map page.
 * Ensures clicking Back can restore the exact pixel position without downward drift.
 */
export function saveLandingReturnPosition(section: string): void {
  if (typeof window === "undefined") return;
  const validSection = getValidReturnSection(section);
  if (!validSection) return;

  const scrollY = getLandingContentScrollY();
  const payload: SavedLandingReturnState = {
    section: validSection,
    scrollY: Number.isFinite(scrollY) ? Math.max(0, scrollY) : 0,
    vw: window.innerWidth,
    vh: window.innerHeight,
  };

  try {
    window.sessionStorage.setItem(RETURN_SCROLL_KEY, JSON.stringify(payload));
    window.sessionStorage.removeItem(RETURN_ARMED_KEY);
  } catch {
    // Ignore storage quota/privacy mode failures; query param fallback remains active.
  }
}

/**
 * Marks that navigation back to `/` originated from a map page (in-app Back or browser Back).
 */
export function armLandingReturn(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(RETURN_ARMED_KEY, "1");
  } catch {
    // Ignore storage failures.
  }
}

export function clearLandingReturnState(): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(RETURN_SCROLL_KEY);
    window.sessionStorage.removeItem(RETURN_ARMED_KEY);
  } catch {
    // Ignore storage failures.
  }
}

function readSavedReturnState(): SavedLandingReturnState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(RETURN_SCROLL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedLandingReturnState>;
    const validSection = getValidReturnSection(parsed.section ?? null);
    if (
      !validSection ||
      typeof parsed.scrollY !== "number" ||
      !Number.isFinite(parsed.scrollY) ||
      typeof parsed.vw !== "number" ||
      typeof parsed.vh !== "number"
    ) {
      return null;
    }
    return {
      section: validSection,
      scrollY: Math.max(0, parsed.scrollY),
      vw: parsed.vw,
      vh: parsed.vh,
    };
  } catch {
    return null;
  }
}

/**
 * Computes whether returning to `/` needs a cream curtain and/or exact scroll restoration.
 */
export function peekLandingRestorePlan(): LandingRestorePlan {
  if (typeof window === "undefined") {
    return { section: null, exactScrollY: null, shouldCurtain: false };
  }

  const params = new URLSearchParams(window.location.search);
  const urlSection = getValidReturnSection(params.get("section"));
  let isArmed = false;
  try {
    isArmed = window.sessionStorage.getItem(RETURN_ARMED_KEY) === "1";
  } catch {
    isArmed = false;
  }

  const saved = readSavedReturnState();
  const targetSection = urlSection ?? (isArmed && saved ? saved.section : null);
  if (!targetSection) {
    return { section: null, exactScrollY: null, shouldCurtain: false };
  }

  const viewportMatches =
    saved !== null &&
    saved.section === targetSection &&
    Math.abs(saved.vw - window.innerWidth) <= VIEWPORT_TOLERANCE_PX &&
    Math.abs(saved.vh - window.innerHeight) <= VIEWPORT_TOLERANCE_PX;

  // Reject bogus ~0px saved values when targeting sections strictly below Hero
  const isPlausibleForSection =
    saved !== null &&
    (targetSection === "beranda" || saved.scrollY > 150);

  const exactScrollY =
    viewportMatches && isPlausibleForSection && saved ? saved.scrollY : null;
  const shouldCurtain =
    exactScrollY !== null ? exactScrollY > 2 : targetSection !== "beranda";

  return {
    section: targetSection,
    exactScrollY,
    shouldCurtain,
  };
}

/**
 * Computes the fallback Y scroll offset for a landing section when no exact saved position exists.
 */
export function getLandingSectionScrollY(targetId: string): number | null {
  if (typeof window === "undefined") return null;

  if (targetId === "beranda") return 0;

  if (targetId === "tentang") {
    const storySt = ScrollTrigger.getById("story-master");
    if (storySt) {
      return Math.round(
        storySt.start + (storySt.end - storySt.start) * STORY_SETTLED_PROGRESS
      );
    }
  }

  const elem = document.getElementById(targetId);
  if (!elem) return null;

  return Math.max(
    0,
    Math.round(elem.getBoundingClientRect().top + getLandingContentScrollY())
  );
}

/**
 * Jumps immediately (without smooth tween lag) to `targetY` and syncs ScrollTrigger & navbar contrast.
 */
export function applyImmediateLandingScroll(targetY: number): number {
  if (typeof window === "undefined") return 0;

  const clampedY = Math.min(getMaxContentScrollY(), Math.max(0, targetY));
  const smoother = ScrollSmoother.get();

  if (smoother) {
    smoother.scrollTop(clampedY);
  } else {
    window.scrollTo({ top: clampedY, behavior: "auto" });
  }

  ScrollTrigger.update();
  window.dispatchEvent(new Event("rintik:scroll-update"));

  return clampedY;
}

export interface ScrollToLandingOptions {
  immediate?: boolean;
}

/**
 * Scrolls to a landing page section using `ScrollSmoother` when active or native scroll fallback.
 * For `"tentang"`, targets the settled red card state (SS4) inside `story-master`.
 */
export function scrollToLandingSection(
  targetId: string,
  options: ScrollToLandingOptions = {}
): void {
  if (typeof window === "undefined") return;

  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;
  const smooth = !options.immediate && !prefersReducedMotion;

  const notifyScrollListeners = () => {
    window.requestAnimationFrame(() => {
      window.dispatchEvent(new Event("rintik:scroll-update"));
    });
  };

  const targetY = getLandingSectionScrollY(targetId);
  if (targetY === null) return;

  const clampedY = Math.min(getMaxContentScrollY(), Math.max(0, targetY));
  const smoother = ScrollSmoother.get();

  if (smoother) {
    if (smoother.paused()) {
      smoother.paused(false);
    }

    if (!smooth) {
      smoother.scrollTop(clampedY);
      ScrollTrigger.update();
    } else {
      const maxContent = getMaxContentScrollY();
      const stEnd = smoother.scrollTrigger?.end ?? 0;
      const windowTargetY =
        maxContent > 0 && stEnd > 0 ? (clampedY / maxContent) * stEnd : clampedY;
      window.scrollTo({ top: windowTargetY, behavior: "auto" });
    }
    notifyScrollListeners();
    return;
  }

  const behavior: ScrollBehavior = smooth ? "smooth" : "auto";
  window.scrollTo({ top: clampedY, behavior });
  notifyScrollListeners();
}
