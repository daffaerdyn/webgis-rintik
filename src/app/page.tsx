"use client";

import { useState } from "react";
import { LandingNavbar } from "@/components/landing/LandingNavbar";
import { LandingSmoothScroll } from "@/components/landing/LandingSmoothScroll";
import { HeroSection } from "@/components/landing/HeroSection";
import { StoryStageWrapper } from "@/components/landing/StoryStageWrapper";
import { ResearchStepsSection } from "@/components/landing/ResearchStepsSection";

export default function HomePage() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [backdropHost, setBackdropHost] = useState<HTMLDivElement | null>(null);
  const [overlayHost, setOverlayHost] = useState<HTMLDivElement | null>(null);

  return (
    <div className="relative min-h-svh w-full bg-bg-cream text-stone-900 selection:bg-primary selection:text-black">
      {/* Top Fixed Floating Navigation and Drawer (outside #smooth-wrapper) */}
      <LandingNavbar isOpen={isMenuOpen} setIsOpen={setIsMenuOpen} />

      {/* Fixed Viewport Host Layers (outside #smooth-wrapper so fixed positioning stays locked) */}
      <div
        ref={setBackdropHost}
        id="landing-fixed-backdrop"
        className="fixed inset-0 z-0 pointer-events-none"
        aria-hidden="true"
      />
      <div ref={setOverlayHost} id="landing-fixed-overlays" />

      {/* GSAP ScrollSmoother Container */}
      <LandingSmoothScroll>
        {/* Main Landing Page 8-Stage Choreography Flow */}
        <main className="w-full relative">
          {/* Stage 1: Hero Section with Logo & Menu Option inside Container */}
          <HeroSection
            isMenuOpen={isMenuOpen}
            onToggleMenu={() => setIsMenuOpen((prev) => !prev)}
          />

          {/* Stages 2 to 4C: Unified Story, Features, & District Statistics with 1 Continuous Background */}
          <StoryStageWrapper backdropHost={backdropHost} />

          {/* Stage 4D, 5, 6, 7, 8: 3-Step Guided Research & Shutter Closing to Amber Footer */}
          <ResearchStepsSection overlayHost={overlayHost} />
        </main>
      </LandingSmoothScroll>
    </div>
  );
}
