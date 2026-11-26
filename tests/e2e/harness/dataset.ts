import fs from 'node:fs';
import path from 'node:path';

export interface UmkmRecord {
    id_umkm: string;
    nama_umkm: string;
    kategori: string;
    deskripsi_produk: string;
    alamat: string;
    kecamatan: string;
    kelurahan: string;
    latitude: number;
    longitude: number;
    range_harga: string;
    rating: number | null;
    source: string;
    collected_at: string;
}

export interface DatasetStats {
    total: number;
    perKecamatan: Record<string, number>;
    perKategori: Record<string, number>;
    bounds: {
        minLat: number;
        maxLat: number;
        minLng: number;
        maxLng: number;
    };
}

let cachedDataset: UmkmRecord[] | null = null;
let cachedStats: DatasetStats | null = null;

/**
 * Resolves path to the authoritative master UMKM dataset (PRD 10.1a):
 * public/data/master_umkm_final_update.geojson — 1.225 record final yang dipakai aplikasi.
 */
function findDatasetPath(): string {
    const candidatePaths = [
        path.resolve(process.cwd(), 'public/data/master_umkm_final_update.geojson'),
        path.resolve(process.cwd(), 'rintik-app/webgis-rintik/public/data/master_umkm_final_update.geojson'),
    ];

    for (const p of candidatePaths) {
        if (fs.existsSync(p)) return p;
    }
    throw new Error(`Master dataset GeoJSON not found in candidate paths: ${candidatePaths.join(', ')}`);
}

/** Normalisasi nama kecamatan sesuai src/lib/constants.ts (mis. "Tanahsareal" -> "Tanah Sareal"). */
function normalizeKecamatan(name: string): string {
    return name.trim() === 'Tanahsareal' ? 'Tanah Sareal' : name.trim();
}

/**
 * Loads the verified 1,225 UMKM dataset from the final GeoJSON.
 */
export function loadMasterDataset(): UmkmRecord[] {
    if (cachedDataset) return cachedDataset;

    const filePath = findDatasetPath();
    const json = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    const features = Array.isArray(json.features) ? json.features : [];
    if (features.length === 0) {
        throw new Error('Dataset file is empty or missing features');
    }

    const data: UmkmRecord[] = [];
    for (const f of features) {
        const p = f.properties ?? {};
        const [lng, lat] = f.geometry?.coordinates ?? [NaN, NaN];
        const ratingParsed = p.rating === null || p.rating === undefined || p.rating === '' ? null : Number(p.rating);
        data.push({
            id_umkm: String(p.id_umkm),
            nama_umkm: String(p.nama_umkm ?? ''),
            kategori: String(p.kategori ?? ''),
            deskripsi_produk: String(p.deskripsi_produk ?? ''),
            alamat: String(p.alamat ?? ''),
            kecamatan: normalizeKecamatan(String(p.kecamatan ?? '')),
            kelurahan: String(p.kelurahan ?? ''),
            latitude: Number(lat),
            longitude: Number(lng),
            range_harga: String(p.range_harga ?? ''),
            rating: ratingParsed !== null && Number.isFinite(ratingParsed) ? ratingParsed : null,
            source: String(p.source ?? ''),
            collected_at: String(p.collected_at ?? ''),
        });
    }

    cachedDataset = data;
    return data;
}

/**
 * Returns pre-calculated statistics across the 1,225 dataset.
 */
export function getDatasetStatistics(): DatasetStats {
    if (cachedStats) return cachedStats;

    const data = loadMasterDataset();
    const perKecamatan: Record<string, number> = {};
    const perKategori: Record<string, number> = {};

    let minLat = 90;
    let maxLat = -90;
    let minLng = 180;
    let maxLng = -180;

    for (const item of data) {
        perKecamatan[item.kecamatan] = (perKecamatan[item.kecamatan] || 0) + 1;
        perKategori[item.kategori] = (perKategori[item.kategori] || 0) + 1;

        if (item.latitude < minLat) minLat = item.latitude;
        if (item.latitude > maxLat) maxLat = item.latitude;
        if (item.longitude < minLng) minLng = item.longitude;
        if (item.longitude > maxLng) maxLng = item.longitude;
    }

    cachedStats = {
        total: data.length,
        perKecamatan,
        perKategori,
        bounds: { minLat, maxLat, minLng, maxLng },
    };

    return cachedStats;
}
