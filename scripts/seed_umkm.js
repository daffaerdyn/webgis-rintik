const fs = require('fs');
const path = require('path');
const { createClient } = require('@supabase/supabase-js');

// Baca .env.local
const envPath = path.resolve(__dirname, '../.env.local');
if (fs.existsSync(envPath)) {
    const envLines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    envLines.forEach(line => {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith('#')) return;
        const idx = trimmed.indexOf('=');
        if (idx > 0) {
            const key = trimmed.slice(0, idx).trim();
            const val = trimmed.slice(idx + 1).trim();
            process.env[key] = val;
        }
    });
}

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !serviceKey) {
    console.error('ERROR: NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY tidak ditemukan di .env.local');
    console.error('Untuk menjalankan seed langsung via script Node.js, tambahkan:');
    console.error('NEXT_PUBLIC_SUPABASE_URL=https://... dan SUPABASE_SERVICE_ROLE_KEY=eyJh... ke file .env.local');
    console.error('\nAlternatif: Jalankan file SQL langsung di Supabase SQL Editor:');
    console.error('supabase/sql/replace_umkm_dataset.sql');
    process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceKey);

// Normalisasi wilayah agar 100% konsisten dengan src/lib/constants.ts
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

function textOrNull(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).trim();
    return s.length > 0 ? s : null;
}

async function run() {
    const geojsonPath = path.resolve(__dirname, '../public/data/master_umkm_final_update.geojson');
    const raw = fs.readFileSync(geojsonPath, 'utf8');
    const geojson = JSON.parse(raw);
    const features = Array.isArray(geojson.features) ? geojson.features : [];

    if (features.length !== 1225) {
        throw new Error(`Expected 1225 features in ${geojsonPath}, found ${features.length}`);
    }

    console.log('1. Mengosongkan tabel umkm lama...');
    const { error: delErr } = await supabase.from('umkm').delete().neq('id_umkm', 'DUMMY_ID_THAT_DELETES_ALL');
    if (delErr) {
        console.error('Gagal delete:', delErr.message);
        process.exit(1);
    }

    console.log(`2. Memulai insert ${features.length} data UMKM dari GeoJSON...`);
    const BATCH_SIZE = 100;
    for (let i = 0; i < features.length; i += BATCH_SIZE) {
        const batch = features.slice(i, i + BATCH_SIZE).map(feat => {
            const p = feat.properties || {};
            const coords = Array.isArray(feat.geometry?.coordinates) ? feat.geometry.coordinates : [];
            const lng = Number(coords[0] ?? p.longitude);
            const lat = Number(coords[1] ?? p.latitude);
            const ratingNum = p.rating !== null && p.rating !== undefined && p.rating !== '' ? Number(p.rating) : NaN;

            return {
                id_umkm: textOrNull(p.id_umkm),
                nama_umkm: textOrNull(p.nama_umkm),
                kategori: textOrNull(p.kategori),
                deskripsi_produk: textOrNull(p.deskripsi_produk),
                alamat: textOrNull(p.alamat),
                kecamatan: normalizeRegion(p.kecamatan),
                kelurahan: normalizeRegion(p.kelurahan),
                latitude: lat,
                longitude: lng,
                range_harga: textOrNull(p.range_harga),
                rating: Number.isFinite(ratingNum) ? ratingNum : null,
                source: textOrNull(p.source),
                collected_at: textOrNull(p.collected_at) || '2026-09-23 06:20:00+07:00',
                geom: {
                    type: 'Point',
                    coordinates: [lng, lat]
                }
            };
        });

        const { error: insErr } = await supabase.from('umkm').insert(batch);
        if (insErr) {
            console.error(`Gagal batch ${i} - ${i + batch.length}:`, insErr.message);
            process.exit(1);
        }
        process.stdout.write(`\rInserted ${Math.min(i + BATCH_SIZE, features.length)} / ${features.length} UMKM`);
    }

    console.log('\n\nMigrasi UMKM berhasil!');
}

run().catch((err) => {
    console.error('FATAL:', err);
    process.exit(1);
});
