"use client";

import React, { useState, useRef, useEffect, useCallback, useId } from "react";
import { createPortal } from "react-dom";
import { ChevronDown } from "lucide-react";

export interface ModernSelectOption<T extends string = string> {
  value: T;
  triggerLabel?: string;
  label: string;
  /** Rentang atau ambang angka yang ditampilkan sebagai teks pendamping tanpa kotak */
  inlineMeta?: string;
  description?: string;
  /** Info singkat di sisi kanan baris (misal "16 kelurahan") */
  rightMeta?: string;
  count?: number;
  icon?: React.ReactNode;
  /** Warna titik penanda kategori */
  dotColor?: string;
}

export interface ModernSelectProps<T extends string = string> {
  value: T;
  onChange: (value: T) => void;
  options: readonly ModernSelectOption<T>[];
  leadingIcon?: React.ReactNode;
  menuTitle?: string;
  menuFooterNote?: string;
  ariaLabel: string;
  placeholder?: string;
  title?: string;
  disabled?: boolean;
  isActive?: boolean;
  size?: "sm" | "md";
  rounded?: "xl" | "full";
  minMenuWidth?: number;
  activeTone?: "tint" | "solid";
  /** Mode terkontrol untuk dropdown yang juga bisa dibuka secara programatis */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Override kelas tombol pemicu bila memerlukan warna atau ukuran khusus */
  triggerClassName?: string;
  /** Garis pemisah tipis setelah opsi pertama (berguna untuk memisahkan opsi "Semua") */
  divideFirstOption?: boolean;
}

interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/**
 * Dropdown modern berbasis Portal dengan satu lapisan permukaan bersih tanpa kotak di dalam kotak,
 * posisi adaptif, scrollbar tipis bertema, dan navigasi keyboard penuh.
 */
export function ModernSelect<T extends string = string>({
  value,
  onChange,
  options,
  leadingIcon,
  menuTitle,
  menuFooterNote,
  ariaLabel,
  placeholder,
  title,
  disabled = false,
  isActive = false,
  size = "md",
  rounded = "xl",
  minMenuWidth,
  activeTone = "tint",
  open,
  onOpenChange,
  triggerClassName,
  divideFirstOption = false,
}: ModernSelectProps<T>) {
  const [internalOpen, setInternalOpen] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);

  const isControlled = open !== undefined;
  const isOpen = isControlled ? open : internalOpen;

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const listboxId = useId();

  const selectedOption = options.find((opt) => opt.value === value);

  const computePosition = useCallback((): MenuCoords | null => {
    const trigger = triggerRef.current;
    if (!trigger) return null;
    const rect = trigger.getBoundingClientRect();
    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 12;

    const targetWidth = Math.min(
      Math.max(rect.width, minMenuWidth ?? rect.width),
      viewportW - margin * 2
    );
    const left = Math.max(margin, Math.min(rect.left, viewportW - targetWidth - margin));

    const spaceBelow = viewportH - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow;

    const availableSpace = openUp ? spaceAbove : spaceBelow;
    const maxHeight = Math.min(360, Math.max(160, availableSpace - 6));

    return openUp
      ? {
          left,
          width: targetWidth,
          bottom: viewportH - rect.top + 6,
          maxHeight,
        }
      : {
          left,
          width: targetWidth,
          top: rect.bottom + 6,
          maxHeight,
        };
  }, [minMenuWidth]);

  const setOpenState = useCallback(
    (next: boolean) => {
      if (!isControlled) {
        setInternalOpen(next);
      }
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const openMenu = useCallback(() => {
    if (disabled) return;
    setCoords(computePosition());
    const currentIdx = options.findIndex((o) => o.value === value);
    setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    setOpenState(true);
  }, [disabled, computePosition, options, value, setOpenState]);

  const closeMenu = useCallback(() => {
    setOpenState(false);
    setHighlightedIndex(-1);
  }, [setOpenState]);

  const toggleMenu = () => {
    if (isOpen) {
      closeMenu();
    } else {
      openMenu();
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    const rafId = window.requestAnimationFrame(() => {
      setCoords(computePosition());
      const currentIdx = options.findIndex((o) => o.value === value);
      setHighlightedIndex(currentIdx >= 0 ? currentIdx : 0);
    });

    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeMenu();
        triggerRef.current?.focus();
        return;
      }
      if (e.key === "ArrowDown") {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev + 1) % options.length);
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        setHighlightedIndex((prev) => (prev <= 0 ? options.length - 1 : prev - 1));
        return;
      }
      if (e.key === "Home") {
        e.preventDefault();
        setHighlightedIndex(0);
        return;
      }
      if (e.key === "End") {
        e.preventDefault();
        setHighlightedIndex(options.length - 1);
        return;
      }
      if ((e.key === "Enter" || e.key === " ") && highlightedIndex >= 0) {
        const chosen = options[highlightedIndex];
        if (chosen) {
          e.preventDefault();
          onChange(chosen.value);
          closeMenu();
          triggerRef.current?.focus();
        }
      }
    };

    const handleResize = () => {
      setCoords(computePosition());
    };

    const handleOuterScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && menuRef.current?.contains(target)) {
        return;
      }
      closeMenu();
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    window.addEventListener("scroll", handleOuterScroll, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("scroll", handleOuterScroll, true);
    };
  }, [isOpen, options, highlightedIndex, value, onChange, closeMenu, computePosition]);

  const handleSelectOption = (val: T) => {
    onChange(val);
    closeMenu();
    triggerRef.current?.focus();
  };

  const defaultTriggerClasses = (() => {
    const radiusClass = rounded === "full" ? "rounded-full" : "rounded-xl";
    const sizeClass =
      size === "sm"
        ? "px-2.5 py-1 text-xs gap-1.5"
        : "w-full px-3 py-2 text-xs gap-2";

    if (disabled) {
      return `${radiusClass} ${sizeClass} bg-[var(--track-cream)]/60 text-[var(--ink-muted)] border border-[var(--border-subtle)] cursor-not-allowed opacity-65`;
    }

    if (isActive && activeTone === "solid") {
      return `${radiusClass} ${sizeClass} bg-[var(--brand-orange)] text-[var(--ink-on-dark)] border border-[var(--brand-orange)] font-bold shadow-xs hover:bg-[var(--brand-orange-hover)] cursor-pointer`;
    }

    if (isActive) {
      return `${radiusClass} ${sizeClass} bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border border-[var(--brand-orange)] ring-2 ring-[var(--brand-orange)]/20 font-bold shadow-xs hover:bg-[var(--color-bg)] cursor-pointer`;
    }

    if (size === "sm") {
      return `${radiusClass} ${sizeClass} bg-[var(--bg-surface-white)] text-[var(--ink-primary)] border border-[var(--border-subtle)] font-semibold hover:border-[var(--brand-orange)] hover:bg-[var(--color-bg)] cursor-pointer`;
    }

    return `${radiusClass} ${sizeClass} bg-[var(--color-bg)] text-[var(--ink-primary)] border border-[var(--border-cream)] font-semibold hover:bg-[var(--bg-surface-white)] hover:border-[var(--brand-orange)] cursor-pointer`;
  })();

  const iconColorClass = triggerClassName
    ? "text-current"
    : disabled
      ? "text-[var(--ink-muted)]"
      : isActive && activeTone === "solid"
        ? "text-[var(--ink-on-dark)]"
        : isActive
          ? "text-[var(--brand-orange)]"
          : "text-[var(--ink-muted)]";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        onClick={toggleMenu}
        title={title}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={ariaLabel}
        className={`flex items-center justify-between border outline-none transition-colors select-none active:scale-[0.99] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] ${
          triggerClassName ?? defaultTriggerClasses
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0 truncate">
          {leadingIcon && <span className={`shrink-0 ${iconColorClass}`}>{leadingIcon}</span>}
          <span className="truncate">
            {selectedOption?.triggerLabel ?? selectedOption?.label ?? placeholder ?? ariaLabel}
          </span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          } ${iconColorClass}`}
        />
      </button>

      {isOpen &&
        coords &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={ariaLabel}
            data-rintik-select-menu="true"
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              position: "fixed",
              left: `${coords.left}px`,
              width: `${coords.width}px`,
              top: coords.top !== undefined ? `${coords.top}px` : undefined,
              bottom: coords.bottom !== undefined ? `${coords.bottom}px` : undefined,
              zIndex: 90,
            }}
            className="bg-[var(--bg-surface-white)] rounded-2xl border border-[var(--border-cream)] shadow-lg overflow-hidden flex flex-col animate-dropdown-in font-[var(--font-sans)]"
          >
            {menuTitle && (
              <div className="px-4 pt-3 pb-2 border-b border-[var(--border-subtle)]">
                <span className="text-[11px] font-bold text-[var(--ink-muted)] block">
                  {menuTitle}
                </span>
              </div>
            )}

            <div
              style={{ maxHeight: `${coords.maxHeight}px` }}
              className="overflow-y-auto rintik-scroll py-1"
            >
              {options.map((opt, idx) => {
                const isSelected = opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                const showDividerAfter = divideFirstOption && idx === 0 && options.length > 1;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => handleSelectOption(opt.value)}
                    className={`w-full text-left px-4 py-2.5 transition-colors flex items-center justify-between gap-3 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)] ${
                      showDividerAfter ? "border-b border-[var(--border-subtle)]" : ""
                    } ${
                      isSelected
                        ? "bg-[var(--color-bg)]"
                        : isHighlighted
                          ? "bg-[var(--color-bg)]/55"
                          : "bg-transparent hover:bg-[var(--color-bg)]/55"
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      {opt.dotColor && (
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full mt-1 shrink-0"
                          style={{ backgroundColor: opt.dotColor }}
                        />
                      )}
                      {opt.icon && (
                        <span
                          className={`mt-0.5 shrink-0 ${
                            isSelected ? "text-[var(--brand-orange)]" : "text-[var(--ink-muted)]"
                          }`}
                        >
                          {opt.icon}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-1.5 flex-wrap">
                          <span
                            className={`text-xs leading-snug ${
                              isSelected
                                ? "font-bold text-[var(--ink-primary)]"
                                : "font-semibold text-[var(--ink-primary)]"
                            }`}
                          >
                            {opt.label}
                          </span>
                          {opt.inlineMeta && (
                            <span
                              className={`text-[11px] leading-snug ${
                                isSelected
                                  ? "font-bold text-[var(--brand-orange)]"
                                  : "font-medium text-[var(--ink-secondary)]"
                              }`}
                            >
                              ({opt.inlineMeta})
                            </span>
                          )}
                        </div>
                        {opt.description && (
                          <p className="text-[11px] text-[var(--ink-muted)] leading-snug mt-0.5">
                            {opt.description}
                          </p>
                        )}
                      </div>
                    </div>

                    {(opt.rightMeta || opt.count !== undefined) && (
                      <div className="flex items-center gap-2 shrink-0">
                        {opt.rightMeta && (
                          <span
                            className={`text-[11px] whitespace-nowrap ${
                              isSelected
                                ? "font-semibold text-[var(--ink-secondary)]"
                                : "font-medium text-[var(--ink-muted)]"
                            }`}
                          >
                            {opt.rightMeta}
                          </span>
                        )}
                        {opt.count !== undefined && (
                          <span
                            className={`text-[11px] tabular-nums ${
                              isSelected
                                ? "font-bold text-[var(--brand-orange)]"
                                : "font-semibold text-[var(--ink-muted)]"
                            }`}
                          >
                            {opt.count.toLocaleString("id-ID")}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {menuFooterNote && (
              <div className="px-4 py-2 border-t border-[var(--border-subtle)] text-[11px] text-[var(--ink-muted)] leading-snug">
                {menuFooterNote}
              </div>
            )}
          </div>,
          document.body
        )}
    </>
  );
}

export default ModernSelect;
