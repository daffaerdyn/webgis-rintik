/**
 * Pemuatan & normalisasi Master UMKM (PRD 10.1a — 1.225 record final).
 *
 * Aturan PRD yang dijaga di sini:
 * - BR-04 / AC-21: atribut kosong TIDAK diisi nilai perkiraan (tidak ada rating/harga/deskripsi default).
 * - FR-03: record tanpa koordinat valid TIDAK ditampilkan di peta.
 * - BR-05 / BR-20: field `source` asli dibawa sampai ke UI.
 */
import type { UmkmItem } from "@/components/map/MapPengunjungUI";
import { BOGOR_BOUNDS, KATEGORI_VALID, normalizeRegionString } from "./constants";

export const UMKM_GEOJSON_URL = "/data/master_umkm_final_update.geojson";
export const DATA_TIDAK_TERSEDIA = "Data tidak tersedia";

const TAG_KOORDINAT_KELURAHAN = "[koordinat diperbaiki ke kelurahan]";
const TAG_KOORDINAT_RUAS_JALAN = "[koordinat diperbaiki ke ruas jalan]";

/** true jika koordinat record ini masih bersifat perkiraan (kelurahan atau ruas jalan, PRD 10.1a). */
export function isKoordinatKelurahan(source?: string | null): boolean {
  if (!source) return false;
  const lower = source.toLowerCase();
  return lower.includes(TAG_KOORDINAT_KELURAHAN) || lower.includes(TAG_KOORDINAT_RUAS_JALAN);
}

/** true jika koordinat record ini ditempatkan pada ruas jalan sesuai alamat (bukan titik presisi gerai). */
export function isKoordinatRuasJalan(source?: string | null): boolean {
  return !!source && source.toLowerCase().includes(TAG_KOORDINAT_RUAS_JALAN);
}

/** Teks sumber tanpa penanda teknis koordinat. */
export function formatSumber(source?: string | null): string {
  if (!source) return DATA_TIDAK_TERSEDIA;
  return (
    source
      .replace(TAG_KOORDINAT_KELURAHAN, "")
      .replace(TAG_KOORDINAT_RUAS_JALAN, "")
      .trim() || DATA_TIDAK_TERSEDIA
  );
}

function textOrNull(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s.length > 0 ? s : null;
}

function numberOrNull(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function isValidBogorCoord(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= BOGOR_BOUNDS.minLat &&
    lat <= BOGOR_BOUNDS.maxLat &&
    lng >= BOGOR_BOUNDS.minLng &&
    lng <= BOGOR_BOUNDS.maxLng
  );
}

/** Ubah satu record (properti GeoJSON atau baris API) menjadi UmkmItem, atau null jika tidak valid. */
export function toUmkmItem(
  p: Record<string, unknown>,
  coords?: { lat: unknown; lng: unknown }
): UmkmItem | null {
  const id = textOrNull(p.id_umkm);
  const nama = textOrNull(p.nama_umkm);
  const kategori = textOrNull(p.kategori);
  const lat = Number(coords ? coords.lat : p.latitude);
  const lng = Number(coords ? coords.lng : p.longitude);

  // Record tanpa identitas, kategori RINTIK, atau koordinat valid tidak ditampilkan (FR-03, BR-22).
  if (!id || !nama || !kategori || !KATEGORI_VALID.includes(kategori)) return null;
  if (!isValidBogorCoord(lat, lng)) return null;

  return {
    id_umkm: id,
    nama_umkm: nama,
    kategori,
    deskripsi_produk: textOrNull(p.deskripsi_produk),
    alamat: textOrNull(p.alamat),
    kecamatan: normalizeRegionString(textOrNull(p.kecamatan)),
    kelurahan: normalizeRegionString(textOrNull(p.kelurahan)),
    latitude: lat,
    longitude: lng,
    range_harga: textOrNull(p.range_harga),
    rating: numberOrNull(p.rating),
    source: textOrNull(p.source),
  };
}

let cache: Promise<UmkmItem[]> | null = null;

/**
 * Memuat seluruh Master UMKM dari GeoJSON final (sumber yang sama untuk peta,
 * statistik, dan analisis — BR-18 / NFR-15). Hasil di-cache per sesi halaman.
 */
export function loadMasterUmkm(): Promise<UmkmItem[]> {
  if (!cache) {
    cache = fetch(UMKM_GEOJSON_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then((json) => {
        const features = Array.isArray(json?.features) ? json.features : [];
        const items: UmkmItem[] = [];
        for (const f of features) {
          const c = f?.geometry?.type === "Point" ? f.geometry.coordinates : null;
          const item = toUmkmItem(f?.properties ?? {}, c ? { lat: c[1], lng: c[0] } : undefined);
          if (item) items.push(item);
        }
        return items;
      })
      .catch((err) => {
        cache = null; // izinkan percobaan ulang
        throw err;
      });
  }
  return cache;
}
