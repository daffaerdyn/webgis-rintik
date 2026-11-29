"use client";

import { useState } from "react";
import { Navbar } from "@/components/landing/Navbar";
import { SmoothScroll } from "@/components/landing/SmoothScroll";
import { Hero } from "@/components/landing/Hero";
import { StoryWrapper } from "@/components/landing/StoryWrapper";
import { StepsFooter } from "@/components/landing/StepsFooter";

export default function HomePage() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [backdropHost, setBackdropHost] = useState<HTMLDivElement | null>(null);
  const [overlayHost, setOverlayHost] = useState<HTMLDivElement | null>(null);

  return (
    <div className="relative min-h-svh w-full bg-bg-cream text-stone-900 selection:bg-primary selection:text-black">
      {/* Top Fixed Floating Navigation and Drawer (outside #smooth-wrapper) */}
      <Navbar isOpen={isMenuOpen} setIsOpen={setIsMenuOpen} />

      {/* Fixed Viewport Host Layers (outside #smooth-wrapper so fixed positioning stays locked) */}
      <div
        ref={setBackdropHost}
        id="landing-fixed-backdrop"
        className="fixed inset-0 z-0 pointer-events-none"
        aria-hidden="true"
      />
      <div ref={setOverlayHost} id="landing-fixed-overlays" />

      {/* Weighted GSAP ScrollSmoother Container (smooth momentum across desktop, tablet & mobile) */}
      <SmoothScroll isMenuOpen={isMenuOpen}>
        {/* Main Landing Page 8-Stage Choreography Flow */}
        <main className="w-full relative">
          {/* Stage 1: Hero Section with Logo & Menu Option inside Container */}
          <Hero
            isMenuOpen={isMenuOpen}
            onToggleMenu={() => setIsMenuOpen((prev) => !prev)}
          />

          {/* Stages 2 to 4C: Unified Story, Features, & District Statistics with 1 Continuous Background */}
          <StoryWrapper backdropHost={backdropHost} />

          {/* Stage 4D, 5, 6, 7, 8: 3-Step Guided Research & Shutter Closing to Amber Footer */}
          <StepsFooter overlayHost={overlayHost} />
        </main>
      </SmoothScroll>
    </div>
  );
}
