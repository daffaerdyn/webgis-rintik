/**
 * Proximity analysis (PRD FR-17, 9.6) terhadap objek pendukung yang TERSEDIA di dataset final:
 * - jalan_kota_bogor_final.geojson   (4.858 LineString)
 * - sekolah_kota_bogor_final.geojson (633 Point)
 *
 * Semua jarak dalam meter (NFR-05). Jika dataset gagal dimuat, hasil bernilai null dan UI wajib
 * menampilkan pesan "tidak dapat dihitung", bukan angka (BR-13, PRD 12.8).
 */

export const JALAN_GEOJSON_URL = "/data/jalan_kota_bogor_final.geojson";
export const SEKOLAH_GEOJSON_URL = "/data/sekolah_kota_bogor_final.geojson";

const EARTH_RADIUS_M = 6371008.8;
const DEG = Math.PI / 180;

export interface SekolahPoint {
  id: string;
  nama: string;
  jenis: string | null;
  lat: number;
  lng: number;
}

export interface JalanLine {
  id: string;
  nama: string | null;
  kelas: string | null;
  /** koordinat [lng, lat] */
  coords: [number, number][];
  /** bbox untuk penyaringan cepat */
  minLng: number;
  minLat: number;
  maxLng: number;
  maxLat: number;
}

export interface NearestSekolah {
  nama: string;
  jenis: string | null;
  jarak_meter: number;
}

export interface NearestJalan {
  nama: string | null;
  kelas: string | null;
  jarak_meter: number;
}

export interface ProximityResult {
  sekolah_terdekat: NearestSekolah | null;
  jalan_terdekat: NearestJalan | null;
  sekolah_dalam_radius: number | null;
  /** status ketersediaan dataset, untuk pesan yang jujur di UI */
  sekolahTersedia: boolean;
  jalanTersedia: boolean;
}

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const dLat = (lat2 - lat1) * DEG;
  const dLng = (lng2 - lng1) * DEG;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * DEG) * Math.cos(lat2 * DEG) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(a)));
}

function textOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}

let sekolahCache: Promise<SekolahPoint[]> | null = null;
let jalanCache: Promise<JalanLine[]> | null = null;

export function loadSekolah(): Promise<SekolahPoint[]> {
  if (!sekolahCache) {
    sekolahCache = fetch(SEKOLAH_GEOJSON_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        const out: SekolahPoint[] = [];
        for (const f of json?.features ?? []) {
          if (f?.geometry?.type !== "Point") continue;
          const [lng, lat] = f.geometry.coordinates;
          if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
          const p = f.properties ?? {};
          out.push({
            id: String(p.id_sekolah ?? out.length),
            nama: textOrNull(p.nama_sekolah) ?? "Sekolah tanpa nama",
            jenis: textOrNull(p.jenis),
            lat,
            lng,
          });
        }
        return out;
      })
      .catch((e) => {
        sekolahCache = null;
        throw e;
      });
  }
  return sekolahCache;
}

export function loadJalan(): Promise<JalanLine[]> {
  if (!jalanCache) {
    jalanCache = fetch(JALAN_GEOJSON_URL)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((json) => {
        const out: JalanLine[] = [];
        for (const f of json?.features ?? []) {
          const g = f?.geometry;
          const parts: [number, number][][] =
            g?.type === "LineString" ? [g.coordinates] : g?.type === "MultiLineString" ? g.coordinates : [];
          const p = f.properties ?? {};
          for (const coords of parts) {
            if (!Array.isArray(coords) || coords.length < 2) continue;
            let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
            for (const [x, y] of coords) {
              if (x < minLng) minLng = x;
              if (x > maxLng) maxLng = x;
              if (y < minLat) minLat = y;
              if (y > maxLat) maxLat = y;
            }
            out.push({
              id: String(p.id_jalan ?? out.length),
              nama: textOrNull(p.nama_jalan),
              kelas: textOrNull(p.kelas_jalan),
              coords,
              minLng, minLat, maxLng, maxLat,
            });
          }
        }
        return out;
      })
      .catch((e) => {
        jalanCache = null;
        throw e;
      });
  }
  return jalanCache;
}

/**
 * Jarak titik ke segmen garis (meter) memakai proyeksi equirectangular lokal yang berpusat
 * di titik kandidat — akurat pada skala kota (galat < 0,1% untuk jarak beberapa km).
 */
function pointToLineMeters(lat: number, lng: number, line: JalanLine): number {
  const kx = Math.cos(lat * DEG) * DEG * EARTH_RADIUS_M;
  const ky = DEG * EARTH_RADIUS_M;
  let best = Infinity;
  const c = line.coords;
  for (let i = 0; i < c.length - 1; i++) {
    const ax = (c[i][0] - lng) * kx, ay = (c[i][1] - lat) * ky;
    const bx = (c[i + 1][0] - lng) * kx, by = (c[i + 1][1] - lat) * ky;
    const dx = bx - ax, dy = by - ay;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? -(ax * dx + ay * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = ax + t * dx, py = ay + t * dy;
    const d = Math.sqrt(px * px + py * py);
    if (d < best) best = d;
  }
  return best;
}

/** Jarak minimum titik ke bbox (meter, perkiraan bawah) untuk memangkas pencarian. */
function bboxLowerBoundMeters(lat: number, lng: number, l: JalanLine): number {
  const kx = Math.cos(lat * DEG) * DEG * EARTH_RADIUS_M;
  const ky = DEG * EARTH_RADIUS_M;
  const dx = lng < l.minLng ? l.minLng - lng : lng > l.maxLng ? lng - l.maxLng : 0;
  const dy = lat < l.minLat ? l.minLat - lat : lat > l.maxLat ? lat - l.maxLat : 0;
  return Math.sqrt((dx * kx) ** 2 + (dy * ky) ** 2);
}

export function nearestJalan(lat: number, lng: number, jalan: JalanLine[]): NearestJalan | null {
  let best: JalanLine | null = null;
  let bestD = Infinity;
  for (const l of jalan) {
    if (bboxLowerBoundMeters(lat, lng, l) >= bestD) continue;
    const d = pointToLineMeters(lat, lng, l);
    if (d < bestD) {
      bestD = d;
      best = l;
    }
  }
  if (!best) return null;
  return { nama: best.nama, kelas: best.kelas, jarak_meter: Math.round(bestD) };
}

export function nearestSekolah(lat: number, lng: number, sekolah: SekolahPoint[]): NearestSekolah | null {
  let best: SekolahPoint | null = null;
  let bestD = Infinity;
  for (const s of sekolah) {
    const d = haversineMeters(lat, lng, s.lat, s.lng);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  if (!best) return null;
  return { nama: best.nama, jenis: best.jenis, jarak_meter: Math.round(bestD) };
}

export function countSekolahInRadius(lat: number, lng: number, radius: number, sekolah: SekolahPoint[]): number {
  let n = 0;
  for (const s of sekolah) if (haversineMeters(lat, lng, s.lat, s.lng) <= radius) n++;
  return n;
}

/** Format jarak meter → "120 m" / "1,2 km". */
export function formatJarak(m: number): string {
  if (m >= 1000) return `${(m / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })} km`;
  return `${Math.round(m).toLocaleString("id-ID")} m`;
}
