"use client";

import { useState, useRef, useEffect, useCallback, type PointerEvent as ReactPointerEvent } from "react";

export interface UseBottomSheetDragOptions {
  isOpen: boolean;
  onClose: () => void;
}

const EXIT_DURATION_MS = 160;
const SNAP_DURATION_MS = 180;
const VELOCITY_WINDOW_MS = 120;

interface MoveSample {
  y: number;
  t: number;
}

function computeReleaseVelocity(samples: MoveSample[], endY: number, endTime: number): number {
  const cutoff = endTime - VELOCITY_WINDOW_MS;
  let anchor = samples[0];
  for (let i = 0; i < samples.length; i++) {
    if (samples[i].t >= cutoff) {
      anchor = samples[i];
      break;
    }
    anchor = samples[i];
  }
  if (!anchor) return 0;
  const dt = endTime - anchor.t;
  if (dt <= 0) return 0;
  return (endY - anchor.y) / dt;
}

function pushSample(samples: MoveSample[], y: number, t: number) {
  samples.push({ y, t });
  const cutoff = t - VELOCITY_WINDOW_MS;
  while (samples.length > 2 && samples[1].t < cutoff) {
    samples.shift();
  }
}

export function useBottomSheetDrag({
  isOpen,
  onClose,
}: UseBottomSheetDragOptions) {
  const [panelEl, setPanelEl] = useState<HTMLDivElement | null>(null);
  const [scrollEl, setScrollEl] = useState<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const suppressClickUntilRef = useRef<number>(0);
  const finishTimerRef = useRef<number | null>(null);
  const dragCleanupRef = useRef<(() => void) | null>(null);
  const rafIdRef = useRef<number | null>(null);

  const onCloseRef = useRef(onClose);
  const isOpenRef = useRef(isOpen);
  useEffect(() => {
    panelRef.current = panelEl;
    scrollRef.current = scrollEl;
    onCloseRef.current = onClose;
    isOpenRef.current = isOpen;
  }, [panelEl, scrollEl, onClose, isOpen]);

  const cancelPendingMotion = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (finishTimerRef.current !== null) {
      window.clearTimeout(finishTimerRef.current);
      finishTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    const pEl = panelRef.current;
    const sEl = scrollRef.current;
    if (pEl) {
      pEl.style.transform = "";
      pEl.style.transition = "";
      pEl.style.willChange = "";
    }
    if (sEl) {
      sEl.style.overflowY = "";
    }
    return () => {
      cancelPendingMotion();
      if (sEl) {
        sEl.style.overflowY = "";
      }
      if (dragCleanupRef.current) {
        dragCleanupRef.current();
        dragCleanupRef.current = null;
      }
    };
  }, [isOpen, panelEl, scrollEl, cancelPendingMotion]);

  const applyDragTransform = useCallback((dy: number) => {
    const el = panelRef.current;
    if (!el) return;
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
    }
    rafIdRef.current = window.requestAnimationFrame(() => {
      rafIdRef.current = null;
      el.style.transform = dy > 0 ? `translate3d(0, ${dy}px, 0)` : "translate3d(0, 0, 0)";
    });
  }, []);

  const beginDragVisuals = useCallback((lockScroll = false) => {
    const el = panelRef.current;
    const sEl = scrollRef.current;
    if (el) {
      el.style.willChange = "transform";
      el.style.transition = "none";
    }
    if (lockScroll && sEl) {
      sEl.style.overflowY = "hidden";
    }
  }, []);

  const finishDrag = useCallback((finalDy: number, velocityY: number) => {
    const el = panelRef.current;
    const sEl = scrollRef.current;
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (sEl) {
      sEl.style.overflowY = "";
    }

    const panelHeight = el?.getBoundingClientRect().height ?? 480;
    const closeThreshold = Math.min(84, panelHeight * 0.18);
    const shouldClose = finalDy >= closeThreshold || (finalDy >= 22 && velocityY >= 0.3);

    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (shouldClose) {
      suppressClickUntilRef.current = performance.now() + 180;

      if (reducedMotion || !el) {
        if (el) {
          el.style.transform = "";
          el.style.transition = "";
          el.style.willChange = "";
        }
        if (isOpenRef.current) onCloseRef.current();
        return;
      }

      el.style.transition = `transform ${EXIT_DURATION_MS}ms cubic-bezier(0.32, 0.72, 0, 1)`;
      el.style.transform = "translate3d(0, 100%, 0)";

      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
      }
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        el.style.transform = "";
        el.style.transition = "";
        el.style.willChange = "";
        if (isOpenRef.current) onCloseRef.current();
      }, EXIT_DURATION_MS);
    } else {
      if (reducedMotion || !el) {
        if (el) {
          el.style.transform = "";
          el.style.transition = "";
          el.style.willChange = "";
        }
        return;
      }

      el.style.transition = `transform ${SNAP_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`;
      el.style.transform = "translate3d(0, 0, 0)";

      if (finishTimerRef.current !== null) {
        window.clearTimeout(finishTimerRef.current);
      }
      finishTimerRef.current = window.setTimeout(() => {
        finishTimerRef.current = null;
        el.style.transform = "";
        el.style.transition = "";
        el.style.willChange = "";
      }, SNAP_DURATION_MS);
    }
  }, []);

  const handlePointerDown = useCallback(
    (e: ReactPointerEvent<HTMLElement>) => {
      if (typeof window === "undefined" || window.innerWidth >= 640) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const target = e.target as Element | null;
      if (target?.closest('button, a, input, select, textarea, [role="button"]')) {
        return;
      }

      if (dragCleanupRef.current) {
        dragCleanupRef.current();
        dragCleanupRef.current = null;
      }
      cancelPendingMotion();

      const pointerId = e.pointerId;
      const startY = e.clientY;
      const samples: MoveSample[] = [{ y: startY, t: performance.now() }];
      let maxDy = 0;
      let latestDy = 0;
      let dragging = false;

      const handlePointerMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const now = performance.now();
        const dy = moveEvent.clientY - startY;

        if (!dragging && dy > 4) {
          dragging = true;
          beginDragVisuals();
          samples.length = 0;
          samples.push({ y: startY, t: now - 16 });
        }
        if (dragging) {
          latestDy = Math.max(0, dy);
          if (latestDy > maxDy) maxDy = latestDy;
          pushSample(samples, moveEvent.clientY, now);
          applyDragTransform(latestDy);
        }
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", handlePointerMove);
        window.removeEventListener("pointerup", handlePointerUp);
        window.removeEventListener("pointercancel", handlePointerUp);
        if (dragCleanupRef.current === cleanup) {
          dragCleanupRef.current = null;
        }
      };

      const handlePointerUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        cleanup();
        if (dragging) {
          if (maxDy > 6) {
            suppressClickUntilRef.current = performance.now() + 180;
          }
          const velocity = computeReleaseVelocity(samples, upEvent.clientY, performance.now());
          finishDrag(latestDy, velocity);
        }
      };

      dragCleanupRef.current = cleanup;
      window.addEventListener("pointermove", handlePointerMove, { passive: true });
      window.addEventListener("pointerup", handlePointerUp);
      window.addEventListener("pointercancel", handlePointerUp);
    },
    [applyDragTransform, beginDragVisuals, cancelPendingMotion, finishDrag]
  );

  useEffect(() => {
    const targetEl = scrollEl;
    if (!isOpen || !targetEl) return;

    let tracking = false;
    let decided = false;
    let dragging = false;
    let startY = 0;
    let startX = 0;
    let lastY = 0;
    let latestDy = 0;
    const samples: MoveSample[] = [];

    const onTouchStart = (e: TouchEvent) => {
      if (window.innerWidth >= 640 || e.touches.length !== 1) return;
      if (targetEl.scrollTop > 1) return;
      const t = e.touches[0];
      tracking = true;
      decided = false;
      dragging = false;
      startY = t.clientY;
      startX = t.clientX;
      lastY = t.clientY;
      latestDy = 0;
      samples.length = 0;
      samples.push({ y: startY, t: performance.now() });
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!tracking || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;
      const now = performance.now();

      if (!decided) {
        if (Math.abs(dy) < 5 && Math.abs(dx) < 5) return;
        if (dy > 5 && Math.abs(dy) >= Math.abs(dx) && targetEl.scrollTop <= 0) {
          decided = true;
          dragging = true;
          cancelPendingMotion();
          beginDragVisuals(true);
          samples.length = 0;
          samples.push({ y: startY, t: now - 16 });
        } else {
          decided = true;
          tracking = false;
          return;
        }
      }

      if (dragging) {
        latestDy = Math.max(0, dy);
        lastY = t.clientY;
        pushSample(samples, lastY, now);
        applyDragTransform(latestDy);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (!tracking) return;
      tracking = false;
      if (dragging) {
        dragging = false;
        suppressClickUntilRef.current = performance.now() + 180;
        const endY = e.changedTouches[0]?.clientY ?? lastY;
        const velocity = computeReleaseVelocity(samples, endY, performance.now());
        finishDrag(latestDy, velocity);
      }
    };

    targetEl.addEventListener("touchstart", onTouchStart, { passive: true });
    targetEl.addEventListener("touchmove", onTouchMove, { passive: true });
    targetEl.addEventListener("touchend", onTouchEnd, { passive: true });
    targetEl.addEventListener("touchcancel", onTouchEnd, { passive: true });
    return () => {
      targetEl.removeEventListener("touchstart", onTouchStart);
      targetEl.removeEventListener("touchmove", onTouchMove);
      targetEl.removeEventListener("touchend", onTouchEnd);
      targetEl.removeEventListener("touchcancel", onTouchEnd);
    };
  }, [isOpen, scrollEl, applyDragTransform, beginDragVisuals, cancelPendingMotion, finishDrag]);

  const shouldSuppressClick = useCallback(() => {
    return performance.now() < suppressClickUntilRef.current;
  }, []);

  return {
    setPanelEl,
    setScrollEl,
    handlePointerDown,
    shouldSuppressClick,
  };
}
