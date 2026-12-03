export interface SelectTriggerRect {
  left: number;
  top: number;
  bottom: number;
  width: number;
}

export interface SelectPositionInput {
  rect: SelectTriggerRect;
  viewportWidth: number;
  viewportHeight: number;
  minMenuWidth?: number;
  preferredHeight?: number;
  maxCapHeight?: number;
  margin?: number;
  gap?: number;
}

export interface MenuCoords {
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

/**
 * Menghitung posisi dan batas tinggi total kontainer dropdown Portal agar
 * seluruh kartu menu (termasuk judul dan catatan kaki) selalu berada di dalam viewport.
 */
export function computeSelectMenuCoords({
  rect,
  viewportWidth,
  viewportHeight,
  minMenuWidth,
  preferredHeight = 320,
  maxCapHeight = 420,
  margin = 12,
  gap = 6,
}: SelectPositionInput): MenuCoords {
  const safeViewportW = Math.max(0, viewportWidth);
  const safeViewportH = Math.max(0, viewportHeight);

  const targetWidth = Math.min(
    Math.max(rect.width, minMenuWidth ?? rect.width),
    Math.max(0, safeViewportW - margin * 2)
  );
  const maxLeft = Math.max(margin, safeViewportW - targetWidth - margin);
  const left = Math.max(margin, Math.min(rect.left, maxLeft));

  const spaceBelow = Math.max(0, safeViewportH - rect.bottom - margin);
  const spaceAbove = Math.max(0, rect.top - margin);
  const openUp = spaceBelow < preferredHeight && spaceAbove > spaceBelow;

  if (openUp) {
    const bottom = Math.max(margin, safeViewportH - rect.top + gap);
    const maxAllowed = Math.max(0, safeViewportH - bottom - margin);
    return {
      left,
      width: targetWidth,
      bottom,
      maxHeight: Math.min(maxCapHeight, maxAllowed),
    };
  }

  const top = Math.max(margin, rect.bottom + gap);
  const maxAllowed = Math.max(0, safeViewportH - top - margin);
  return {
    left,
    width: targetWidth,
    top,
    maxHeight: Math.min(maxCapHeight, maxAllowed),
  };
}
