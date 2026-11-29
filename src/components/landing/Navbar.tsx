"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { Compass, MapPin } from "lucide-react";
import { motion, AnimatePresence, type Variants } from "framer-motion";
import { SplitLogo } from "./SplitLogo";
import { useSafeReducedMotion } from "./useSafeReducedMotion";
import {
  saveLandingReturnPosition,
  scrollToLandingSection,
} from "./scrollNavigation";

interface MenuItem {
  id: string;
  label: string;
  href: string;
}

const MENU_ITEMS: MenuItem[] = [
  { id: "beranda", label: "BERANDA", href: "#beranda" },
  { id: "tentang", label: "TENTANG", href: "#tentang" },
  { id: "fungsi", label: "FUNGSI", href: "#fungsi" },
];

interface NavbarProps {
  isOpen?: boolean;
  setIsOpen?: (isOpen: boolean | ((prev: boolean) => boolean)) => void;
}

export function Navbar({
  isOpen: controlledIsOpen,
  setIsOpen: controlledSetIsOpen,
}: NavbarProps) {
  const prefersReducedMotion = useSafeReducedMotion();
  const [internalIsOpen, setInternalIsOpen] = useState(false);
  const [hoveredMenu, setHoveredMenu] = useState<string | null>(null);

  const isControlled = controlledIsOpen !== undefined;
  const isOpen = isControlled ? controlledIsOpen : internalIsOpen;
  const setIsOpen = isControlled ? controlledSetIsOpen! : setInternalIsOpen;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, setIsOpen]);

  const toggleMenu = () => setIsOpen((prev) => !prev);
  const closeMenu = () => {
    setIsOpen(false);
    setHoveredMenu(null);
  };

  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, href: string) => {
    e.preventDefault();
    closeMenu();
    scrollToLandingSection(href.replace("#", ""));
  };

  // Variants for vertical Text Mask Reveal
  const maskContainerVariants: Variants = {
    closed: {
      transition: {
        staggerChildren: 0.05,
        staggerDirection: -1,
      },
    },
    open: {
      transition: {
        delayChildren: 0.2,
        staggerChildren: 0.08,
      },
    },
  };

  const maskItemVariants: Variants = {
    closed: {
      y: "120%",
      opacity: 0,
      transition: {
        duration: 0.38,
        ease: [0.65, 0, 1, 0.4],
      },
    },
    open: {
      y: "0%",
      opacity: 1,
      transition: {
        duration: 0.52,
        ease: [0.16, 1, 0.3, 1],
      },
    },
  };

  return (
    <>
      {/* ============================================================== */}
      {/* Top Fixed Header Bar (z-[60]: ALWAYS on top of yellow drawer)   */}
      {/* Positioned comfortably below top border with ample breathing room */}
      {/* ============================================================== */}
      <header className="fixed top-0 left-0 w-full z-[60] px-5 sm:px-7 md:px-10 lg:px-14 xl:px-16 pt-4 sm:pt-5 md:pt-5 lg:pt-6 pt-[max(1rem,env(safe-area-inset-top))] pointer-events-none">
        <div className="w-full max-w-[1200px] mx-auto flex items-center justify-between">
          {/* Persistent Split-Color Logo: strict locked size and position */}
          <SplitLogo
            isMenuOpen={isOpen}
            onLogoClick={closeMenu}
            className="w-24 sm:w-26 md:w-28 lg:w-[116px]"
          />

          {/* Toggle / Close Button: wrapper box rotates +90deg on hover, -90deg back on leave */}
          <button
            type="button"
            onClick={toggleMenu}
            aria-expanded={isOpen}
            aria-label={isOpen ? "Tutup Menu Navigasi" : "Buka Menu Navigasi"}
            className={`w-10 h-10 rounded-lg flex items-center justify-center shadow-md cursor-pointer pointer-events-auto transition-transform duration-400 ease-[cubic-bezier(0.16,1,0.3,1)] hover:rotate-90 active:scale-95 focus-visible:outline-2 focus-visible:outline-focus-ring focus-visible:outline-offset-2 ${
              isOpen
                ? "bg-secondary border border-secondary shadow-secondary/30"
                : "bg-primary border border-secondary/20 shadow-black/20 hover:brightness-105"
            }`}
          >
            {/* Smart Morphing Icon (2 bold lines <-> X) without internal hover rotation */}
            <div className="relative w-4.5 h-4.5 flex items-center justify-center pointer-events-none">
              {/* Top Line (bold h-[2.5px]) */}
              <span
                className={`absolute h-[2.5px] w-4 rounded-full transition-[transform,background-color] duration-300 ease-in-out ${
                  isOpen
                    ? "bg-primary translate-y-0 rotate-45"
                    : "bg-secondary -translate-y-1.5 rotate-0"
                }`}
              />
              {/* Bottom Line (bold h-[2.5px]) */}
              <span
                className={`absolute h-[2.5px] w-4 rounded-full transition-[transform,background-color] duration-300 ease-in-out ${
                  isOpen
                    ? "bg-primary translate-y-0 -rotate-45"
                    : "bg-secondary translate-y-1.5 rotate-0"
                }`}
              />
            </div>
          </button>
        </div>
      </header>

      {/* ============================================================== */}
      {/* AnimatePresence for Slide-Down Drawer (z-50, BEHIND fixed header) */}
      {/* ============================================================== */}
      <AnimatePresence>
        {isOpen && (
          <>
            {/* Backdrop overlay: darkened and softly blurred for high contrast and focus */}
            <motion.div
              key="landing-backdrop"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.45, ease: [0.65, 0, 1, 0.4] }}
              onClick={closeMenu}
              aria-hidden="true"
              className="fixed inset-0 bg-black/70 backdrop-blur-sm z-40 pointer-events-auto"
            />

            {/* Slide-Down Top Drawer with slow-start fast-finish acceleration (ease-in) */}
            <motion.div
              key="landing-drawer"
              initial={{ y: "-100%" }}
              animate={{ y: "0%" }}
              exit={{ y: "-100%" }}
              transition={{
                duration: 0.55,
                ease: [0.65, 0, 1, 0.4], // Setengah waktu lambat dulu, lalu setengah waktu berikutnya melesat cepat
              }}
              style={{ willChange: "transform" }}
              className="fixed top-0 left-0 w-full max-h-[85dvh] overflow-y-auto bg-primary z-50 shadow-2xl flex flex-col px-5 pt-4 pb-7 sm:px-7 sm:pt-5 sm:pb-8 md:px-10 md:pt-5 md:pb-9 lg:px-14 xl:px-16 lg:pt-6 lg:pb-10 border-b-2 border-secondary/20 pt-[max(1rem,env(safe-area-inset-top))]"
            >
              {/* Top Header Spacer Row inside Drawer (matches fixed Header height so red line aligns) */}
              <div
                className="w-full max-w-[1200px] mx-auto flex items-center justify-between h-10 shrink-0 pointer-events-none"
                aria-hidden="true"
              >
                <div className="w-24 sm:w-26 md:w-28 lg:w-[116px] h-full" />
                <div className="w-10 h-10" />
              </div>

              {/* Center Navigation Links: Balanced vertical rhythm without excess bottom margin */}
              <motion.nav
                aria-label="Menu Utama"
                variants={maskContainerVariants}
                initial="closed"
                animate="open"
                exit="closed"
                className="flex flex-col items-center justify-center gap-2 sm:gap-2.5 md:gap-3 pt-1"
              >
                {MENU_ITEMS.map((item) => {
                  const isHovered = hoveredMenu === item.id;
                  const isOtherHovered = hoveredMenu !== null && !isHovered;

                  return (
                    <div key={item.id} className="overflow-hidden py-0.5 px-4">
                      <motion.div variants={maskItemVariants}>
                        <a
                          href={item.href}
                          onClick={(e) => handleNavClick(e, item.href)}
                          onMouseEnter={() => setHoveredMenu(item.id)}
                          onMouseLeave={() => setHoveredMenu(null)}
                          className={`group relative select-none text-xl sm:text-2xl lg:text-[1.5rem] font-semibold tracking-wide text-center focus-visible:outline-2 focus-visible:outline-secondary rounded-md transition-[color,opacity,transform] duration-300 py-1 px-5 min-h-[44px] flex items-center justify-center ${
                            isHovered
                              ? "text-black opacity-100 scale-[1.03]"
                              : isOtherHovered
                              ? "text-secondary opacity-30"
                              : "text-secondary opacity-100"
                          }`}
                        >
                          {/* Rolling Text Reveal Viewport */}
                          <div className="relative overflow-hidden h-[1.3em]">
                            <div className="flex flex-col transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-y-1/2">
                              {/* 1st Line (initial view) */}
                              <span className="block h-[1.3em] leading-[1.3em] text-center">
                                {item.label}
                              </span>
                              {/* 2nd Line (rolls up from below on hover) */}
                              <span className="block h-[1.3em] leading-[1.3em] text-center">
                                {item.label}
                              </span>
                            </div>
                          </div>
                        </a>
                      </motion.div>
                    </div>
                  );
                })}
              </motion.nav>

              {/* Shortcut Langsung ke Halaman Peta WebGIS */}
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }}
                animate={{
                  opacity: 1,
                  y: 0,
                  transition: prefersReducedMotion
                    ? { duration: 0 }
                    : { duration: 0.4, delay: 0.28, ease: [0.16, 1, 0.3, 1] },
                }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 1, y: 0, transition: { duration: 0 } }
                    : { opacity: 0, y: 6, transition: { duration: 0.2 } }
                }
                className="w-full max-w-[440px] mx-auto mt-3 sm:mt-4 pt-3 sm:pt-3.5 border-t border-secondary/20 flex flex-col items-center gap-2"
              >
                <span className="text-[11px] sm:text-xs font-bold text-secondary/85">
                  Langsung ke Peta Interaktif
                </span>
                <div className="flex flex-wrap items-center justify-center gap-2.5 w-full">
                  <Link
                    href="/map/pengunjung"
                    onClick={() => {
                      saveLandingReturnPosition("beranda");
                      closeMenu();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-surface-white hover:bg-bg-cream text-secondary font-bold text-xs sm:text-[13px] border border-secondary/25 shadow-sm active:scale-[0.98] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-secondary whitespace-nowrap"
                  >
                    <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Jelajahi UMKM</span>
                  </Link>

                  <Link
                    href="/map/calon-usaha"
                    onClick={() => {
                      saveLandingReturnPosition("beranda");
                      closeMenu();
                    }}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-full bg-secondary hover:bg-brand-red-dark text-white font-bold text-xs sm:text-[13px] border border-secondary shadow-sm active:scale-[0.98] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black whitespace-nowrap"
                  >
                    <Compass className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>Riset Lokasi Usaha</span>
                  </Link>
                </div>
              </motion.div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
