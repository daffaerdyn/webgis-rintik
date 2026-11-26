export type PriceFilterValue = "all" | "hemat" | "menengah" | "premium";
export type RatingFilterValue = "all" | "below_4_7" | "equal_4_7" | "above_4_7";
export type PriceSortOrder = "none" | "asc" | "desc";
export type RatingSortOrder = "none" | "desc" | "asc";

export interface SortableUmkm {
  range_harga?: string | null;
  rating?: number | null;
  jarak_meter?: number | null;
}

export interface PriceRangeParsed {
  min: number;
  max: number;
}

export interface FilterBucketOption<T extends string> {
  value: T;
  triggerLabel: string;
  shortLabel: string;
  label: string;
  badge?: string;
  description: string;
}

const RATING_EPSILON = 0.0001;

/**
 * Ekstraksi angka nominal harga (min, max) dari string range_harga.
 * Contoh: "Rp 15.000 - Rp 45.000" => { min: 15000, max: 45000 }.
 */
export function parsePriceRange(rangeStr?: string | null): PriceRangeParsed {
  if (!rangeStr) return { min: 0, max: 0 };
  const matches = rangeStr.replace(/\./g, "").match(/\d+/g);
  if (!matches || matches.length === 0) return { min: 0, max: 0 };
  const num1 = parseInt(matches[0], 10) || 0;
  const num2 = matches.length > 1 ? parseInt(matches[1], 10) || num1 : num1;
  return {
    min: Math.min(num1, num2),
    max: Math.max(num1, num2),
  };
}

/**
 * Mencocokkan rentang harga UMKM dengan kategori filter harga berdasarkan batas atas (max):
 * - hemat: <= Rp 50.000
 * - menengah: > Rp 50.000 dan < Rp 100.000
 * - premium: >= Rp 100.000
 */
export function matchesPriceFilter(
  rangeStr: string | null | undefined,
  filter: PriceFilterValue
): boolean {
  if (filter === "all") return true;
  const { min, max } = parsePriceRange(rangeStr);
  if (min <= 0 && max <= 0) return false;
  if (filter === "hemat") return max <= 50000;
  if (filter === "menengah") return max > 50000 && max < 100000;
  if (filter === "premium") return max >= 100000;
  return true;
}

/**
 * Mencocokkan rating UMKM terhadap ambang median 4.7:
 * - below_4_7: < 4.7
 * - equal_4_7: 4.7
 * - above_4_7: > 4.7
 */
export function matchesRatingFilter(
  rating: number | null | undefined,
  filter: RatingFilterValue
): boolean {
  if (filter === "all") return true;
  if (rating === null || rating === undefined || !Number.isFinite(rating)) return false;
  if (filter === "below_4_7") return rating < 4.7 - RATING_EPSILON;
  if (filter === "equal_4_7") return Math.abs(rating - 4.7) <= RATING_EPSILON;
  if (filter === "above_4_7") return rating > 4.7 + RATING_EPSILON;
  return true;
}

export const PRICE_FILTER_OPTIONS: readonly FilterBucketOption<PriceFilterValue>[] = [
  {
    value: "all",
    triggerLabel: "Harga: Semua",
    shortLabel: "Harga",
    label: "Semua Harga",
    description: "Tampilkan seluruh rentang harga",
  },
  {
    value: "hemat",
    triggerLabel: "Terjangkau (≤ Rp 50 rb)",
    shortLabel: "≤ Rp 50 rb",
    label: "Terjangkau",
    badge: "≤ Rp 50.000",
    description: "Kisaran harga maksimal Rp 50.000",
  },
  {
    value: "menengah",
    triggerLabel: "Menengah (> 50 - < 100 rb)",
    shortLabel: "> 50 - < 100 rb",
    label: "Menengah",
    badge: "> 50.000 s/d < 100.000",
    description: "Harga maks. di atas Rp 50.000 hingga di bawah Rp 100.000",
  },
  {
    value: "premium",
    triggerLabel: "Premium (≥ Rp 100 rb)",
    shortLabel: "≥ Rp 100 rb",
    label: "Premium",
    badge: "≥ Rp 100.000",
    description: "Kisaran harga mencapai Rp 100.000 ke atas",
  },
] as const;

export const RATING_FILTER_OPTIONS: readonly FilterBucketOption<RatingFilterValue>[] = [
  {
    value: "all",
    triggerLabel: "Rating: Semua",
    shortLabel: "Rating",
    label: "Semua Rating",
    description: "Tampilkan semua tingkat rating",
  },
  {
    value: "below_4_7",
    triggerLabel: "Cukup Baik (< 4.7)",
    shortLabel: "Rating < 4.7",
    label: "Cukup Baik",
    badge: "< 4.7",
    description: "Rating di bawah 4.7",
  },
  {
    value: "equal_4_7",
    triggerLabel: "Baik (4.7)",
    shortLabel: "Rating 4.7",
    label: "Baik",
    badge: "4.7",
    description: "Rating tepat 4.7",
  },
  {
    value: "above_4_7",
    triggerLabel: "Sangat Baik (> 4.7)",
    shortLabel: "Rating > 4.7",
    label: "Sangat Baik",
    badge: "> 4.7",
    description: "Rating di atas 4.7",
  },
] as const;

export function getPriceFilterLabel(filter: PriceFilterValue): string {
  const found = PRICE_FILTER_OPTIONS.find((opt) => opt.value === filter);
  return found ? (found.badge ? `${found.label} (${found.badge})` : found.label) : "Semua Harga";
}

export function getRatingFilterLabel(filter: RatingFilterValue): string {
  const found = RATING_FILTER_OPTIONS.find((opt) => opt.value === filter);
  return found ? (found.badge ? `${found.label} (${found.badge})` : found.label) : "Semua Rating";
}

/**
 * Pembanding pengurutan daftar UMKM berdasarkan rating, harga, dan jarak terdekat sebagai fallback.
 */
export function compareUmkmItems<T extends SortableUmkm>(
  a: T,
  b: T,
  priceSort: PriceSortOrder,
  ratingSort: RatingSortOrder
): number {
  const distA = a.jarak_meter ?? Number.MAX_SAFE_INTEGER;
  const distB = b.jarak_meter ?? Number.MAX_SAFE_INTEGER;

  if (ratingSort !== "none") {
    const hasRatA = typeof a.rating === "number" && Number.isFinite(a.rating);
    const hasRatB = typeof b.rating === "number" && Number.isFinite(b.rating);
    if (hasRatA !== hasRatB) return hasRatA ? -1 : 1;
    if (hasRatA && hasRatB) {
      const diff = ratingSort === "desc" ? b.rating! - a.rating! : a.rating! - b.rating!;
      if (Math.abs(diff) > RATING_EPSILON) return diff;
    }
  }

  if (priceSort !== "none") {
    const pA = parsePriceRange(a.range_harga);
    const pB = parsePriceRange(b.range_harga);
    const hasPriceA = pA.min > 0 || pA.max > 0;
    const hasPriceB = pB.min > 0 || pB.max > 0;
    if (hasPriceA !== hasPriceB) return hasPriceA ? -1 : 1;
    if (hasPriceA && hasPriceB) {
      const primaryDiff = priceSort === "asc" ? pA.min - pB.min : pB.max - pA.max;
      if (primaryDiff !== 0) return primaryDiff;
      const secondaryDiff = priceSort === "asc" ? pA.max - pB.max : pB.min - pA.min;
      if (secondaryDiff !== 0) return secondaryDiff;
    }
  }

  return distA - distB;
}
