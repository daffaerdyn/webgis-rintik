const fs = require('fs');
const path = require('path');

// Normalisasi ejaan nama wilayah agar 100% konsisten dengan src/lib/constants.ts & layer batas kelurahan
const REGION_NORMALIZATION = {
    tanahsareal: 'Tanah Sareal',
    baranagsiang: 'Baranangsiang',
    tegalega: 'Tegallega',
    kebonkalapa: 'Kebon Kelapa',
    babakanpasar: 'Babakan Pasar',
    pasirjaya: 'Pasir Jaya',
    pasirkuda: 'Pasir Kuda',
    pasirmulya: 'Pasir Mulya',
    balumbangjaya: 'Balumbang Jaya',
    sindangbarang: 'Sindang Barang',
    curugmekar: 'Curug Mekar',
    gunungbatu: 'Gunung Batu',
    kebonpedes: 'Kebon Pedes',
    tegalgundil: 'Tegal Gundil',
    situgede: 'Situ Gede',
};

function normalizeRegion(value) {
    if (value === null || value === undefined) return null;
    const trimmed = String(value).trim();
    if (!trimmed) return null;
    const clean = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
    return REGION_NORMALIZATION[clean] || trimmed;
}

function escapeSql(str) {
    if (str === null || str === undefined) return 'NULL';
    const trimmed = String(str).trim();
    if (trimmed === '') return 'NULL';
    return "'" + trimmed.replace(/'/g, "''") + "'";
}

const geojsonPath = path.resolve(__dirname, '../public/data/master_umkm_final_update.geojson');
const raw = fs.readFileSync(geojsonPath, 'utf8');
const geojson = JSON.parse(raw);
const features = Array.isArray(geojson.features) ? geojson.features : [];

if (features.length !== 1225) {
    throw new Error(`Expected 1225 features in master_umkm_final_update.geojson, found ${features.length}`);
}

console.log(`Membaca ${features.length} record UMKM dari GeoJSON (${geojsonPath})...`);

const BATCH_SIZE = 250;
let sql = `-- =====================================================================
-- RINTIK: MIGRASI DATASET UMKM FINAL (1.225 DATA FINAL)
-- Sumber tunggal kebenaran: public/data/master_umkm_final_update.geojson
-- Menghitung PostGIS geom EPSG:4326 secara otomatis dari latitude & longitude.
-- =====================================================================

BEGIN;

-- 1. Kosongkan tabel UMKM lama
TRUNCATE TABLE public.umkm;

-- 2. Insert data final
`;

for (let i = 0; i < features.length; i += BATCH_SIZE) {
    const batch = features.slice(i, i + BATCH_SIZE);
    sql += `INSERT INTO public.umkm (
    id_umkm, nama_umkm, kategori, deskripsi_produk, alamat,
    kecamatan, kelurahan, latitude, longitude, range_harga,
    rating, source, collected_at, geom
) VALUES\n`;

    const valuesArr = batch.map((feat) => {
        const p = feat.properties || {};
        const coords = Array.isArray(feat.geometry?.coordinates) ? feat.geometry.coordinates : [];
        const lng = Number(coords[0] ?? p.longitude);
        const lat = Number(coords[1] ?? p.latitude);

        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
            throw new Error(`Koordinat tidak valid pada ${p.id_umkm}`);
        }

        const id_umkm = escapeSql(p.id_umkm);
        const nama_umkm = escapeSql(p.nama_umkm);
        const kategori = escapeSql(p.kategori);
        const deskripsi_produk = escapeSql(p.deskripsi_produk);
        const alamat = escapeSql(p.alamat);
        const kecamatan = escapeSql(normalizeRegion(p.kecamatan));
        const kelurahan = escapeSql(normalizeRegion(p.kelurahan));
        const range_harga = escapeSql(p.range_harga);
        const ratingNum = p.rating !== null && p.rating !== undefined && p.rating !== '' ? Number(p.rating) : NaN;
        const rating = Number.isFinite(ratingNum) ? ratingNum : 'NULL';
        const source = escapeSql(p.source);
        const collected_at = escapeSql(p.collected_at || '2026-09-23 06:20:00+07:00');

        const geomSql = `extensions.ST_SetSRID(extensions.ST_MakePoint(${lng}, ${lat}), 4326)`;

        return `(${id_umkm}, ${nama_umkm}, ${kategori}, ${deskripsi_produk}, ${alamat}, ${kecamatan}, ${kelurahan}, ${lat}, ${lng}, ${range_harga}, ${rating}, ${source}, ${collected_at}, ${geomSql})`;
    });

    sql += valuesArr.join(',\n') + ';\n\n';
}

sql += `COMMIT;

-- 3. Verifikasi jumlah data
SELECT count(*) AS total_umkm_baru FROM public.umkm;
`;

const outputPath = path.resolve(__dirname, '../supabase/sql/replace_umkm_dataset.sql');
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, sql, 'utf8');

console.log(`File SQL berhasil digenerate di: ${outputPath}`);
console.log(`Ukuran file: ${(fs.statSync(outputPath).size / 1024).toFixed(2)} KB`);
