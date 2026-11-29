import type { FeatureCollection } from "geojson";
import { normalizeRegionString } from "./constants.ts";
import type { JalanLine, SekolahPoint } from "./proximity.ts";

export type LocationSearchType = "kecamatan" | "kelurahan" | "jalan" | "sekolah";

export interface LocationSearchEntry {
  id: string;
  type: LocationSearchType;
  label: string;
  sublabel: string;
  lat: number;
  lng: number;
  keywords: string;
}

/**
 * Ekstrak seluruh outer ring `[lng, lat][]` dari FeatureCollection GeoJSON Polygon/MultiPolygon.
 */
export function extractOuterRings(geojson: FeatureCollection): number[][][] {
  const rings: number[][][] = [];
  for (const f of geojson.features ?? []) {
    const g = f?.geometry;
    if (!g) continue;
    if (g.type === "Polygon" && Array.isArray(g.coordinates) && g.coordinates[0]) {
      rings.push(g.coordinates[0] as number[][]);
    } else if (g.type === "MultiPolygon" && Array.isArray(g.coordinates)) {
      for (const poly of g.coordinates) {
        if (Array.isArray(poly) && poly[0]) {
          rings.push(poly[0] as number[][]);
        }
      }
    }
  }
  return rings;
}

/**
 * Ray-casting point-in-polygon check untuk kumpulan outer ring `[lng, lat][]`.
 */
export function isPointInPolygonRings(
  lat: number,
  lng: number,
  rings: number[][][]
): boolean {
  for (const ring of rings) {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const xi = ring[i][0],
        yi = ring[i][1];
      const xj = ring[j][0],
        yj = ring[j][1];
      const intersect =
        yi > lat !== yj > lat &&
        lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi;
      if (intersect) inside = !inside;
    }
    if (inside) return true;
  }
  return false;
}

function ringBounds(ring: number[][]): {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
  area: number;
  centroid: { lat: number; lng: number } | null;
} {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  let doubleArea = 0;
  let cx = 0;
  let cy = 0;

  for (let i = 0; i < ring.length; i++) {
    const [x0, y0] = ring[i];
    if (x0 < minLng) minLng = x0;
    if (x0 > maxLng) maxLng = x0;
    if (y0 < minLat) minLat = y0;
    if (y0 > maxLat) maxLat = y0;

    const [x1, y1] = ring[(i + 1) % ring.length];
    const cross = x0 * y1 - x1 * y0;
    doubleArea += cross;
    cx += (x0 + x1) * cross;
    cy += (y0 + y1) * cross;
  }

  const area = Math.abs(doubleArea) * 0.5;
  const centroid =
    Math.abs(doubleArea) > 1e-12
      ? { lat: cy / (3 * doubleArea), lng: cx / (3 * doubleArea) }
      : Number.isFinite(minLat)
        ? { lat: (minLat + maxLat) * 0.5, lng: (minLng + maxLng) * 0.5 }
        : null;

  return { minLng, maxLng, minLat, maxLat, area, centroid };
}

/**
 * Menghitung titik representatif yang dijamin berada di dalam poligon (bukan di luar lengkungan).
 */
export function computePolygonInteriorPoint(
  rings: number[][][]
): { lat: number; lng: number } | null {
  if (!rings || rings.length === 0) return null;

  // Pilih ring terbesar sebagai representasi utama wilayah
  let bestRing = rings[0];
  let bestMeta = ringBounds(rings[0]);
  for (let i = 1; i < rings.length; i++) {
    const meta = ringBounds(rings[i]);
    if (meta.area > bestMeta.area) {
      bestMeta = meta;
      bestRing = rings[i];
    }
  }

  if (
    bestMeta.centroid &&
    isPointInPolygonRings(bestMeta.centroid.lat, bestMeta.centroid.lng, [bestRing])
  ) {
    return bestMeta.centroid;
  }

  // Fallback scanline horizontal di beberapa ketinggian untuk menjamin titik di dalam poligon non-konveks
  const fractions = [0.5, 0.35, 0.65, 0.25, 0.75];
  for (const frac of fractions) {
    const scanY = bestMeta.minLat + (bestMeta.maxLat - bestMeta.minLat) * frac;
    const xs: number[] = [];
    for (let i = 0, j = bestRing.length - 1; i < bestRing.length; j = i++) {
      const [xi, yi] = bestRing[i];
      const [xj, yj] = bestRing[j];
      if ((yi <= scanY && yj > scanY) || (yj <= scanY && yi > scanY)) {
        const xHit = xi + ((scanY - yi) * (xj - xi)) / (yj - yi);
        xs.push(xHit);
      }
    }
    xs.sort((a, b) => a - b);
    let bestWidth = -1;
    let midX: number | null = null;
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const w = xs[k + 1] - xs[k];
      if (w > bestWidth) {
        bestWidth = w;
        midX = (xs[k] + xs[k + 1]) * 0.5;
      }
    }
    if (midX !== null && isPointInPolygonRings(scanY, midX, [bestRing])) {
      return { lat: scanY, lng: midX };
    }
  }

  return bestMeta.centroid;
}

/**
 * Membangun indeks pencarian lokal untuk 6 Kecamatan & 68 Kelurahan Kota Bogor.
 */
export function buildWilayahSearchEntries(
  wilayahGeoJson: FeatureCollection
): LocationSearchEntry[] {
  const kelurahanEntries: LocationSearchEntry[] = [];
  const ringsByKecamatan = new Map<string, number[][][]>();
  const seenKelurahan = new Set<string>();

  for (const f of wilayahGeoJson.features ?? []) {
    const g = f?.geometry;
    if (!g) continue;
    const rings: number[][][] = [];
    if (g.type === "Polygon" && g.coordinates?.[0]) {
      rings.push(g.coordinates[0] as number[][]);
    } else if (g.type === "MultiPolygon") {
      for (const poly of g.coordinates ?? []) {
        if (poly?.[0]) rings.push(poly[0] as number[][]);
      }
    }
    if (rings.length === 0) continue;

    const p = (f.properties || {}) as Record<string, unknown>;
    const rawKel = String(
      p.nama_kelurahan || p.kelurahan || p.WADMKD || p.KELURAHAN || ""
    ).trim();
    const rawKec = String(
      p.nama_kecamatan || p.kecamatan || p.WADMKC || p.KECAMATAN || ""
    ).trim();

    const kecName = normalizeRegionString(rawKec);
    const kelName = normalizeRegionString(rawKel);

    if (kecName) {
      const existing = ringsByKecamatan.get(kecName) ?? [];
      existing.push(...rings);
      ringsByKecamatan.set(kecName, existing);
    }

    if (kelName) {
      const center = computePolygonInteriorPoint(rings);
      if (center) {
        const key = `${kecName.toLowerCase()}::${kelName.toLowerCase()}`;
        if (!seenKelurahan.has(key)) {
          seenKelurahan.add(key);
          kelurahanEntries.push({
            id: `kel-${key}`,
            type: "kelurahan",
            label: kelName,
            sublabel: kecName ? `Kelurahan · Kec. ${kecName}` : "Kelurahan · Kota Bogor",
            lat: center.lat,
            lng: center.lng,
            keywords: `${rawKel} ${kelName} ${rawKec} ${kecName} kelurahan`.toLowerCase(),
          });
        }
      }
    }
  }

  const kecamatanEntries: LocationSearchEntry[] = [];
  for (const [kecName, rings] of ringsByKecamatan.entries()) {
    const center = computePolygonInteriorPoint(rings);
    if (!center) continue;
    kecamatanEntries.push({
      id: `kec-${kecName.toLowerCase()}`,
      type: "kecamatan",
      label: kecName,
      sublabel: "Kecamatan · Kota Bogor",
      lat: center.lat,
      lng: center.lng,
      keywords: `${kecName} kecamatan bogor`.toLowerCase(),
    });
  }

  kecamatanEntries.sort((a, b) => a.label.localeCompare(b.label, "id-ID"));
  kelurahanEntries.sort((a, b) => a.label.localeCompare(b.label, "id-ID"));

  return [...kecamatanEntries, ...kelurahanEntries];
}

/**
 * Membangun indeks pencarian unik ruas jalan dari GeoJSON jaringan jalan Kota Bogor.
 */
export function buildJalanSearchEntries(jalanList: JalanLine[]): LocationSearchEntry[] {
  const byName = new Map<string, JalanLine[]>();
  for (const seg of jalanList) {
    if (!seg.nama) continue;
    const clean = seg.nama.trim();
    if (!clean || clean.toLowerCase() === "jalan tanpa nama") continue;
    const key = clean.toLowerCase();
    const list = byName.get(key) ?? [];
    list.push(seg);
    byName.set(key, list);
  }

  const entries: LocationSearchEntry[] = [];
  for (const [key, segs] of byName.entries()) {
    // Pilih segmen tengah berdasarkan jumlah segmen terurut bujur agar koordinat tepat di jalan
    const sorted = [...segs].sort(
      (a, b) => (a.minLng + a.maxLng) * 0.5 - (b.minLng + b.maxLng) * 0.5
    );
    const midSeg = sorted[Math.floor(sorted.length / 2)];
    const midCoord = midSeg.coords[Math.floor(midSeg.coords.length / 2)];
    if (!midCoord || midCoord.length < 2) continue;
    const [lng, lat] = midCoord;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;

    entries.push({
      id: `jalan-${key}`,
      type: "jalan",
      label: midSeg.nama!.trim(),
      sublabel: midSeg.kelas || "Ruas Jalan Kota Bogor",
      lat,
      lng,
      keywords: `${midSeg.nama} ${midSeg.kelas ?? ""} jalan`.toLowerCase(),
    });
  }

  entries.sort((a, b) => a.label.localeCompare(b.label, "id-ID"));
  return entries;
}

/**
 * Membangun indeks pencarian fasilitas sekolah & kampus Kota Bogor.
 */
export function buildSekolahSearchEntries(
  sekolahList: SekolahPoint[]
): LocationSearchEntry[] {
  const entries: LocationSearchEntry[] = [];
  const seen = new Set<string>();
  for (const s of sekolahList) {
    if (!s.nama || !Number.isFinite(s.lat) || !Number.isFinite(s.lng)) continue;
    const dedup = `${s.nama.toLowerCase()}::${s.lat.toFixed(4)}::${s.lng.toFixed(4)}`;
    if (seen.has(dedup)) continue;
    seen.add(dedup);
    entries.push({
      id: `sekolah-${s.id}`,
      type: "sekolah",
      label: s.nama,
      sublabel: s.jenis ? `Sekolah · ${s.jenis}` : "Sekolah / Kampus",
      lat: s.lat,
      lng: s.lng,
      keywords: `${s.nama} ${s.jenis ?? ""} sekolah kampus`.toLowerCase(),
    });
  }
  entries.sort((a, b) => a.label.localeCompare(b.label, "id-ID"));
  return entries;
}

const TYPE_PRIORITY: Record<LocationSearchType, number> = {
  kecamatan: 40,
  kelurahan: 30,
  jalan: 15,
  sekolah: 10,
};

/**
 * Mencari lokasi terbaik dari indeks lokal (Kecamatan, Kelurahan, Jalan, Sekolah).
 * Jika query kosong, mengembalikan daftar Kecamatan sebagai pintasan cepat.
 */
export function searchLocations(
  entries: LocationSearchEntry[],
  query: string,
  limit = 8
): LocationSearchEntry[] {
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!q) {
    return entries.filter((e) => e.type === "kecamatan").slice(0, limit);
  }

  const scored: { entry: LocationSearchEntry; score: number }[] = [];

  for (const entry of entries) {
    const labelLower = entry.label.toLowerCase();
    let score = 0;

    if (labelLower === q) {
      score = 1000;
    } else if (labelLower.startsWith(q)) {
      score = 700;
    } else if (labelLower.includes(` ${q}`)) {
      score = 520;
    } else if (labelLower.includes(q)) {
      score = 320;
    } else if (entry.keywords.includes(q)) {
      score = 140;
    } else {
      continue;
    }

    score += TYPE_PRIORITY[entry.type];
    scored.push({ entry, score });
  }

  scored.sort(
    (a, b) => b.score - a.score || a.entry.label.localeCompare(b.entry.label, "id-ID")
  );
  return scored.slice(0, limit).map((s) => s.entry);
}
