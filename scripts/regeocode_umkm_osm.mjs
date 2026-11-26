#!/usr/bin/env node
/**
 * RINTIK Offline GIS Data Engineering Pipeline
 * --------------------------------------------
 * Meningkatkan presisi koordinat pada 831 record UMKM bertanda
 * `[koordinat diperbaiki ke kelurahan]` menggunakan:
 *   - Langkah A: OpenStreetMap Overpass API POI & alamat bangunan eksak (cached)
 *   - Langkah B: Pencocokan ruas jalan lokal `jalan_kota_bogor_final.geojson`
 *   - Langkah C: Nominatim structured geocoding (1.15s rate limit + cache)
 *
 * Guardrail wajib:
 *   1. Tidak menyentuh 394 record yang sudah presisi.
 *   2. Validasi Point-in-Polygon ketat pada 68 poligon kelurahan Kota Bogor + BOGOR_BOUNDS.
 *   3. Tidak mengubah atribut identitas, kategori, wilayah, harga, atau rating.
 *   4. Menjaga kejujuran metadata `source` (PRD BR-04).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const APP_ROOT = path.resolve(__dirname, '..');

// ============================================================================
// CLI FLAGS
// ============================================================================
const args = process.argv.slice(2);
function getArg(name, fallback = null) {
  const idx = args.indexOf(name);
  if (idx !== -1 && idx + 1 < args.length) return args[idx + 1];
  return fallback;
}
const DRY_RUN = args.includes('--dry-run');
const SKIP_NOMINATIM = args.includes('--skip-nominatim');
const CACHE_DIR = path.resolve(getArg('--cache-dir', path.join(__dirname, '.cache')));
const BACKUP_DIR = path.resolve(getArg('--backup-dir', path.join(CACHE_DIR, 'backup')));
const REPORT_PATH = path.resolve(getArg('--report', path.join(CACHE_DIR, 'regeocode_audit_report.json')));

const UMKM_PATH = path.join(APP_ROOT, 'public/data/master_umkm_final_update.geojson');
const ADM_PATH = path.join(APP_ROOT, 'public/data/ADMINISTRASIDESA_AR_25K_KotaBogor.geojson');
const JALAN_PATH = path.join(APP_ROOT, 'public/data/jalan_kota_bogor_final.geojson');

const TAG_KELURAHAN = '[koordinat diperbaiki ke kelurahan]';
const TAG_RUAS_JALAN = '[koordinat diperbaiki ke ruas jalan]';

// Sinkron dengan src/lib/constants.ts
const BOGOR_BOUNDS = {
  minLat: -6.70,
  maxLat: -6.48,
  minLng: 106.70,
  maxLng: 106.88,
};

const NORMALISASI_WILAYAH = {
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

function normalizeRegionString(name) {
  if (!name) return '';
  const trimmed = String(name).trim();
  const stripped = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  return NORMALISASI_WILAYAH[stripped] || trimmed;
}

function regionKey(name) {
  return normalizeRegionString(name).toLowerCase().replace(/[^a-z0-9]/g, '');
}

// ============================================================================
// GEOMETRY & POINT-IN-POLYGON UTILITIES
// ============================================================================
function ringBBox(ring) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return [minX, minY, maxX, maxY];
}

function pointInRing(pt, ring) {
  let inside = false;
  const [x, y] = pt;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) {
      inside = !inside;
    }
  }
  return inside;
}

function pointInPolygon(pt, rings, bbox) {
  if (bbox && (pt[0] < bbox[0] || pt[0] > bbox[2] || pt[1] < bbox[1] || pt[1] > bbox[3])) {
    return false;
  }
  if (!rings.length || !pointInRing(pt, rings[0])) return false;
  for (let i = 1; i < rings.length; i++) {
    if (pointInRing(pt, rings[i])) return false;
  }
  return true;
}

function pointInGeometry(pt, geometry, bbox) {
  if (!geometry) return false;
  if (geometry.type === 'Polygon') {
    return pointInPolygon(pt, geometry.coordinates, bbox);
  }
  if (geometry.type === 'MultiPolygon') {
    return geometry.coordinates.some((poly) => pointInPolygon(pt, poly, bbox));
  }
  return false;
}

function isValidBogorBounds(lng, lat) {
  return (
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lat >= BOGOR_BOUNDS.minLat &&
    lat <= BOGOR_BOUNDS.maxLat &&
    lng >= BOGOR_BOUNDS.minLng &&
    lng <= BOGOR_BOUNDS.maxLng
  );
}

function round6(n) {
  return Number(Number(n).toFixed(6));
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function stableHash01(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

// ============================================================================
// TEXT NORMALIZATION & STREET EXTRACTION
// ============================================================================
function normIndoText(s) {
  return (s || '')
    .toLowerCase()
    .replace(/['’`&]/g, ' ')
    // Pisahkan titik/garis miring agar "H.Saptadji" / "Dr.Semeru" terpisah jadi kata utuh
    .replace(/[./_,;()\-]+/g, ' ')
    .replace(/\bwaroen[gk]\b/g, 'warung')
    .replace(/\bdapoer\b/g, 'dapur')
    .replace(/\broemah\b/g, 'rumah')
    .replace(/\bcoffe\b/g, 'coffee')
    .replace(/\bkoffie\b/g, 'coffee')
    .replace(/\bbaso\b/g, 'bakso')
    .replace(/\bmi\b/g, 'mie')
    .replace(/\bsurken\b/g, 'suryakencana')
    .replace(/\bsurya\s+kencana\b/g, 'suryakencana')
    .replace(/\bsoleh\b/g, 'sholeh')
    .replace(/\bsaptadji\b/g, 'saptaji')
    .replace(/\bhadprawira\b/g, 'hadiprawira')
    .replace(/\bhadiprawiara\b/g, 'hadiprawira')
    .replace(/\bhadi\s+prawira\b/g, 'hadiprawira')
    .replace(/\bindak\b/g, 'indah')
    .replace(/\bbawag\b/g, 'bawah')
    .replace(/\babdulah\b/g, 'abdullah')
    .replace(/\bsumeru\b/g, 'semeru')
    .replace(/\bledjen\b/g, 'letjen')
    .replace(/\bjendral\b/g, 'jenderal')
    .replace(/\bjend\b/g, 'jenderal')
    .replace(/\bbrigjend\b/g, 'brigjen')
    .replace(/\bbrigen\b/g, 'brigjen')
    .replace(/\bbrigadir\s+jenderal\b/g, 'brigjen')
    .replace(/\bmayjend\b/g, 'mayjen')
    .replace(/\bletjend\b/g, 'letjen')
    .replace(/\bkapt\b/g, 'kapten')
    .replace(/\bkol\b/g, 'kolonel')
    .replace(/\bdr\b/g, 'dokter')
    .replace(/\bh\b/g, 'haji')
    .replace(/\bkh\b/g, 'kyai haji')
    .replace(/\bkiai\b/g, 'kyai')
    .replace(/\ba\s+yani\b/g, 'ahmad yani')
    .replace(/\bm\s+a\s+salmun\b/g, 'ma salmun')
    .replace(/\br\s+e\s+martadinata\b/g, 're martadinata')
    .replace(/\br\s+e\s+abdullah\b/g, 're abdullah')
    .replace(/\bprof\b/g, 'profesor')
    .replace(/\bir\b/g, 'insinyur')
    .replace(/\bmesjid\b/g, 'masjid')
    .replace(/\biii\b/g, '3')
    .replace(/\bii\b/g, '2')
    .replace(/\bi\b/g, '1')
    .replace(/\biv\b/g, '4')
    .replace(/\bv\b/g, '5')
    .replace(/\bvi\b/g, '6')
    .replace(/\bvii\b/g, '7')
    .replace(/\bviii\b/g, '8')
    .replace(/\bix\b/g, '9')
    .replace(/\bx\b/g, '10')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeRoadName(name) {
  let s = normIndoText(name);
  s = s.replace(/^(jalan|jln|jl)\s+/g, '');
  s = s.replace(/^(gang|gg)\s+/g, 'gang ');
  return s.trim();
}

function levenshtein(a, b) {
  const m = a.length, n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
    }
  }
  return dp[m][n];
}

function extractNumbersSignature(str) {
  return (str.match(/\b\d+[a-z]?\b/g) || []).join(',');
}

function extractHouseNumber(alamat) {
  if (!alamat) return null;
  // Hanya ambil setelah no./nomor/nmr yang bukan bagian dari RT/RW
  const cleaned = alamat.replace(/\brt\.?\s*\d+[\s/.-]*rw\.?\s*\d+/gi, ' ');
  const m = cleaned.match(/\b(?:no\.?|nomor|nmr\.?)\s*([0-9]+[a-z]?)\b/i);
  return m ? m[1].toLowerCase() : null;
}

function extractStreetCandidates(alamat, kelurahan, kecamatan) {
  if (!alamat) return [];
  const raw = alamat.trim();
  const candidates = [];

  const kelNorm = normIndoText(normalizeRegionString(kelurahan));
  const kecNorm = normIndoText(normalizeRegionString(kecamatan));

  // Tangkap baik "Jl. X" maupun "Jl.X" (tanpa spasi setelah titik)
  const jlRe = /\b(?:jl|jln|jalan)(?:\.\s*|\s+)([a-z0-9.\s'\/-]+?)(?=(?:,|;|\bno\.?\s*\d+|\bno\.?(?:\s|\.|$)|\bnmr\.?|\bnomor\b|\brt\.?\s*\d*|\brw\.?\s*\d*|\b\d{2,3}\s*\/\s*\d{2,3}\b|\bblok\b|\bds\s*\/?\s*kel\b|\bkel\.?(?:\s|\.|$)|\bkelurahan\b|\bkec\.?(?:\s|\.|$)|\bkecamatan\b|\bkota\b|\bjawa\b|\b16\d{3}\b|\bperum|\bkomp|\btaman\b|\bgg\.?|\bgang\b|$))/gi;
  let m;
  while ((m = jlRe.exec(raw)) !== null) {
    let rawSeg = m[1].replace(/\.([a-zA-Z])/g, '. $1').replace(/\s+/g, ' ').trim();
    let cleaned = normalizeRoadName(rawSeg);
    // Hapus buntut nama kecamatan/kelurahan hanya jika bukan bagian inti seperti "raya empang" atau "desa curug"
    if (kecNorm && cleaned.endsWith(' ' + kecNorm)) {
      const stripped = cleaned.slice(0, -(kecNorm.length + 1)).trim();
      if (stripped && !['raya', 'desa', 'gang'].includes(stripped)) cleaned = stripped;
    }
    if (kelNorm && cleaned !== kelNorm && cleaned.endsWith(' ' + kelNorm)) {
      const stripped = cleaned.slice(0, -(kelNorm.length + 1)).trim();
      if (stripped && !['raya', 'desa', 'gang'].includes(stripped)) cleaned = stripped;
    }
    cleaned = cleaned.replace(/\s+bogor(\s+(barat|timur|utara|selatan|tengah))?$/g, '').trim();
    if (cleaned.length >= 3 && !/^\d+$/.test(cleaned)) {
      candidates.push({ type: 'jalan', name: cleaned, raw: rawSeg });
    }
  }

  const ggRe = /\b(?:gg|gang)(?:\.\s*|\s+)([a-z0-9.\s'\/-]+?)(?=(?:,|;|\bno\.?\s*\d+|\bno\.?(?:\s|\.|$)|\bnmr\.?|\bnomor\b|\brt\.?\s*\d*|\brw\.?\s*\d*|\b\d{2,3}\s*\/\s*\d{2,3}\b|\bblok\b|\bds\s*\/?\s*kel\b|\bkel\.?(?:\s|\.|$)|\bkelurahan\b|\bkec\.?(?:\s|\.|$)|\bkecamatan\b|\bkota\b|\bjawa\b|\b16\d{3}\b|$))/gi;
  while ((m = ggRe.exec(raw)) !== null) {
    let rawSeg = m[1].replace(/\.([a-zA-Z])/g, '. $1').replace(/\s+/g, ' ').trim();
    let cleaned = normalizeRoadName('gang ' + rawSeg);
    if (kecNorm && cleaned.endsWith(' ' + kecNorm)) {
      const stripped = cleaned.slice(0, -(kecNorm.length + 1)).trim();
      if (stripped && stripped !== 'gang') cleaned = stripped;
    }
    if (kelNorm && cleaned.endsWith(' ' + kelNorm)) {
      const stripped = cleaned.slice(0, -(kelNorm.length + 1)).trim();
      if (stripped && stripped !== 'gang') cleaned = stripped;
    }
    cleaned = cleaned.replace(/\s+bogor(\s+(barat|timur|utara|selatan|tengah))?$/g, '').trim();
    if (cleaned.length >= 7) {
      candidates.push({ type: 'gang', name: cleaned, raw: 'Gang ' + rawSeg });
    }
  }

  // Deduplikasi berdasarkan name
  const seen = new Set();
  return candidates.filter((c) => {
    if (seen.has(c.name)) return false;
    seen.add(c.name);
    return true;
  });
}

// ============================================================================
// OVERPASS API (LANGKAH A) & NOMINATIM (LANGKAH C) FETCHERS WITH CACHE
// ============================================================================
async function loadOrFetchOverpass() {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  const cachePath = path.join(CACHE_DIR, 'overpass_bogor_pois_full.json');
  if (fs.existsSync(cachePath) && fs.statSync(cachePath).size > 1000) {
    const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8'));
    console.log(`[Cache] Overpass POIs dimuat (${parsed.elements?.length ?? 0} elemen) dari ${cachePath}`);
    return parsed;
  }

  const query = `
[out:json][timeout:60];
(
  node["shop"](-6.69,106.71,-6.50,106.87);
  way["shop"](-6.69,106.71,-6.50,106.87);
  node["amenity"]["name"](-6.69,106.71,-6.50,106.87);
  way["amenity"]["name"](-6.69,106.71,-6.50,106.87);
  node["craft"](-6.69,106.71,-6.50,106.87);
  way["craft"](-6.69,106.71,-6.50,106.87);
  node["office"](-6.69,106.71,-6.50,106.87);
  way["office"](-6.69,106.71,-6.50,106.87);
  node["tourism"]["name"](-6.69,106.71,-6.50,106.87);
  way["tourism"]["name"](-6.69,106.71,-6.50,106.87);
  node["healthcare"]["name"](-6.69,106.71,-6.50,106.87);
  way["healthcare"]["name"](-6.69,106.71,-6.50,106.87);
  node["addr:housenumber"]["addr:street"](-6.69,106.71,-6.50,106.87);
  way["addr:housenumber"]["addr:street"](-6.69,106.71,-6.50,106.87);
);
out center;
`.trim();

  const endpoints = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.openstreetmap.fr/api/interpreter',
  ];

  for (const url of endpoints) {
    try {
      console.log(`[Overpass] Mengambil POI Kota Bogor dari ${url}...`);
      const res = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'User-Agent': 'RINTIK-WebGIS-Bogor-DataEngineering/1.0 (academic-gis-project@ipb.ac.id)',
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: AbortSignal.timeout(55000),
      });
      if (!res.ok) {
        console.warn(`[Overpass] HTTP ${res.status} dari ${url}`);
        continue;
      }
      const data = await res.json();
      if (Array.isArray(data?.elements)) {
        fs.writeFileSync(cachePath, JSON.stringify(data), 'utf8');
        console.log(`[Overpass] Tersimpan ${data.elements.length} elemen ke ${cachePath}`);
        return data;
      }
    } catch (err) {
      console.warn(`[Overpass] Error dari ${url}: ${err.message}`);
    }
  }
  throw new Error('Gagal mengunduh data dari semua mirror Overpass API.');
}

function loadNominatimCache() {
  const cachePath = path.join(CACHE_DIR, 'nominatim_cache.json');
  if (fs.existsSync(cachePath)) {
    return { path: cachePath, data: JSON.parse(fs.readFileSync(cachePath, 'utf8')) };
  }
  return { path: cachePath, data: {} };
}

function saveNominatimCache(cacheObj) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
  fs.writeFileSync(cacheObj.path, JSON.stringify(cacheObj.data, null, 2), 'utf8');
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let lastNominatimRequestAt = 0;

async function queryNominatimStructured(streetQuery, cacheObj) {
  const key = streetQuery.toLowerCase().trim();
  if (key in cacheObj.data) {
    return { results: cacheObj.data[key], fromCache: true };
  }

  for (let attempt = 1; attempt <= 2; attempt++) {
    // Patuhi rate limit Nominatim minimal 1.15 detik per request
    const now = Date.now();
    const elapsed = now - lastNominatimRequestAt;
    if (lastNominatimRequestAt > 0 && elapsed < 1150) {
      await sleep(1150 - elapsed);
    }
    lastNominatimRequestAt = Date.now();

    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('addressdetails', '1');
    url.searchParams.set('street', streetQuery);
    url.searchParams.set('city', 'Bogor');
    url.searchParams.set('country', 'Indonesia');
    url.searchParams.set('viewbox', `${BOGOR_BOUNDS.minLng},${BOGOR_BOUNDS.maxLat},${BOGOR_BOUNDS.maxLng},${BOGOR_BOUNDS.minLat}`);
    url.searchParams.set('bounded', '1');
    url.searchParams.set('limit', '5');

    const res = await fetch(url.toString(), {
      headers: {
        'User-Agent': 'RINTIK-WebGIS-Bogor-DataEngineering/1.0 (academic-gis-project@ipb.ac.id)',
        'Accept-Language': 'id,en',
      },
      signal: AbortSignal.timeout(20000),
    });

    if (res.status === 503 || res.status === 429) {
      if (attempt < 2) {
        await sleep(2500);
        continue;
      }
      throw new Error(`Nominatim HTTP ${res.status} for street="${streetQuery}"`);
    }
    if (!res.ok) {
      throw new Error(`Nominatim HTTP ${res.status} for street="${streetQuery}"`);
    }
    const results = await res.json();
    cacheObj.data[key] = results;
    return { results, fromCache: false };
  }
}

// ============================================================================
// MAIN PIPELINE
// ============================================================================
const GENERIC_BIZ_WORDS = new Set([
  'warung', 'toko', 'kedai', 'rumah', 'makan', 'rm', 'dapur', 'kafe', 'cafe', 'coffee', 'kopi',
  'bakery', 'cake', 'cakes', 'cookies', 'snack', 'food', 'kuliner', 'jasa', 'service', 'servis',
  'laundry', 'cell', 'konter', 'counter', 'butik', 'boutique', 'collection', 'craft', 'umkm',
  'ibu', 'pak', 'bu', 'mas', 'teh', 'kang', 'bang', 'mba', 'mbah', 'nasi', 'mie', 'ayam',
  'bakso', 'soto', 'seblak', 'sate', 'goreng', 'bakar', 'kue', 'roti', 'es', 'minuman',
  'makanan', 'jajanan', 'bogor', 'jaya', 'mandiri', 'berkah', 'barokah', 'mulia', 'abadi',
  'sejahtera', 'putra', 'putri', 'cv', 'pt', 'ud', 'dan', 'and', 'the', 'by', 'official',
  'kitchen', 'mart', 'store', 'shop', 'house', 'outlet', 'cabang', 'pusat', 'burger', 'padang',
  'sunda', 'khas', 'masakan', 'aneka', 'catering', 'frozen', 'olahan', 'pangan', 'segar',
  'geprek', 'penyet', 'pecel', 'lele', 'susu', 'bubur', 'martabak', 'pempek', 'dimsum',
  'jus', 'salad', 'bumbu', 'kripik', 'keripik', 'tempe', 'tahu', 'ikan', 'daging', 'sapi',
  'kambing', 'seafood', 'distro', 'tailor', 'jahit', 'percetakan', 'fotocopy', 'digital',
  'printing', 'studio', 'salon', 'barbershop', 'klinik', 'apotek',
]);

function isRoadNameMatch(candidateName, roadNorm) {
  if (!candidateName || !roadNorm || roadNorm.length < 3) return { ok: false, score: 0 };

  const candNum = extractNumbersSignature(candidateName);
  const roadNum = extractNumbersSignature(roadNorm);
  // Jangan pernah cocokkan "Sukasari 1" ke "Sukasari 2" atau "Hegarmanah 1b" ke "1a"
  if (candNum !== roadNum) {
    // Pengecualian aman: hanya jika salah satunya tidak punya nomor dan bukan kasus sub-jalan bernomor
    return { ok: false, score: 0 };
  }

  if (candidateName === roadNorm) return { ok: true, score: 1.0, method: 'exact' };

  const candNoRaya = candidateName.replace(/^raya\s+/, '');
  const roadNoRaya = roadNorm.replace(/^raya\s+/, '');
  if (candNoRaya === roadNoRaya && candNoRaya.length >= 4) {
    return { ok: true, score: 0.96, method: 'no-raya' };
  }

  // Strip gelar/jabatan umum di Indonesia
  const stripHonorifics = (s) =>
    s.replace(/\b(haji|kyai|dokter|raden|raya|jenderal|kapten|letjen|brigjen|mayjen|kolonel|profesor|insinyur)\b/g, '')
     .replace(/\s+/g, ' ')
     .trim();
  const cCore = stripHonorifics(candidateName);
  const rCore = stripHonorifics(roadNorm);

  if (cCore.length >= 5 && rCore.length >= 5) {
    if (cCore === rCore) return { ok: true, score: 0.94, method: 'core-exact' };
    // e.g. "letjen ibrahim adjie sindang barang" dimulai dengan "letjen ibrahim adjie"
    if (cCore.startsWith(rCore + ' ') && rCore.split(' ').length >= 2) {
      return { ok: true, score: 0.90, method: 'prefix-core' };
    }
    if (cCore.length >= 8 && rCore.length >= 8) {
      const dist = levenshtein(cCore, rCore);
      const sim = 1 - dist / Math.max(cCore.length, rCore.length);
      if (sim >= 0.84) {
        return { ok: true, score: sim, method: `fuzzy(${sim.toFixed(2)})` };
      }
    }
  }
  return { ok: false, score: 0 };
}

function pickPointOnRoadSegments(segmentsInside, idUmkm, kelObj) {
  if (!segmentsInside.length) return null;
  // Urutkan deterministik berdasarkan koordinat awal agar idempoten
  const sorted = [...segmentsInside].sort((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1]);
  const totalLen = sorted.reduce((acc, seg) => {
    let len = 0;
    for (let i = 0; i < seg.length - 1; i++) {
      len += Math.hypot(seg[i + 1][0] - seg[i][0], seg[i + 1][1] - seg[i][1]);
    }
    return acc + Math.max(len, 1e-7);
  }, 0);

  const tGlobal = 0.15 + stableHash01(idUmkm) * 0.70; // di tengah 15%..85% ruas jalan
  let target = tGlobal * totalLen;

  for (const seg of sorted) {
    for (let i = 0; i < seg.length - 1; i++) {
      const p1 = seg[i];
      const p2 = seg[i + 1];
      const d = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
      if (d >= target || (seg === sorted[sorted.length - 1] && i === seg.length - 2)) {
        const ratio = d > 0 ? Math.min(1, Math.max(0, target / d)) : 0.5;
        const lng = round6(p1[0] + (p2[0] - p1[0]) * ratio);
        const lat = round6(p1[1] + (p2[1] - p1[1]) * ratio);
        if (isValidBogorBounds(lng, lat) && pointInGeometry([lng, lat], kelObj.feat.geometry, kelObj.bbox)) {
          return [lng, lat];
        }
      }
      target -= d;
    }
  }

  // Fallback: coba titik tengah setiap segmen, lalu vertex yang masih lolos setelah round6
  for (const seg of sorted) {
    for (let i = 0; i < seg.length - 1; i++) {
      const lng = round6((seg[i][0] + seg[i + 1][0]) / 2);
      const lat = round6((seg[i][1] + seg[i + 1][1]) / 2);
      if (isValidBogorBounds(lng, lat) && pointInGeometry([lng, lat], kelObj.feat.geometry, kelObj.bbox)) {
        return [lng, lat];
      }
    }
    for (const pt of seg) {
      const lng = round6(pt[0]);
      const lat = round6(pt[1]);
      if (isValidBogorBounds(lng, lat) && pointInGeometry([lng, lat], kelObj.feat.geometry, kelObj.bbox)) {
        return [lng, lat];
      }
    }
  }
  return null;
}

function updateSourcePoi(oldSource, note) {
  const clean = (oldSource || '').replace(TAG_KELURAHAN, '').replace(/\s+/g, ' ').trim();
  if (!clean) return note;
  if (clean.includes(note)) return clean;
  return `${clean}; ${note}`;
}

function updateSourceRoad(oldSource, roadNote) {
  let clean = (oldSource || '').replace(TAG_KELURAHAN, '').replace(/\s+/g, ' ').trim();
  if (roadNote && !clean.toLowerCase().includes(roadNote.toLowerCase())) {
    clean = clean ? `${clean}; ${roadNote}` : roadNote;
  }
  return `${clean} ${TAG_RUAS_JALAN}`.trim();
}

async function main() {
  console.log('=== RINTIK Offline GIS Data Engineering Pipeline ===');
  console.log(`Mode: ${DRY_RUN ? 'DRY-RUN (tidak menulis GeoJSON)' : 'APPLY (memperbarui GeoJSON)'}`);
  console.log(`Cache dir: ${CACHE_DIR}`);

  // 1. Pastikan backup aman tersedia sebelum modifikasi
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const backupPath = path.join(BACKUP_DIR, 'master_umkm_final_update.geojson.bak');
  if (!fs.existsSync(backupPath)) {
    fs.copyFileSync(UMKM_PATH, backupPath);
    console.log(`[Backup] Salinan awal disimpan ke ${backupPath}`);
  } else {
    console.log(`[Backup] Salinan sudah tersedia di ${backupPath}`);
  }

  const umkmGeo = JSON.parse(fs.readFileSync(UMKM_PATH, 'utf8'));
  const admGeo = JSON.parse(fs.readFileSync(ADM_PATH, 'utf8'));
  const jalanGeo = JSON.parse(fs.readFileSync(JALAN_PATH, 'utf8'));

  if (!Array.isArray(umkmGeo.features) || umkmGeo.features.length !== 1225) {
    throw new Error(`Jumlah record UMKM tidak valid: ${umkmGeo.features?.length}`);
  }

  // 2. Indeks 68 poligon kelurahan
  const admMap = new Map();
  for (const feat of admGeo.features) {
    const k = regionKey(feat.properties?.nama_kelurahan);
    admMap.set(k, {
      feat,
      bbox: ringBBox(feat.geometry.coordinates[0]),
    });
  }

  // 3. Muat / ambil 1x Overpass POI Kota Bogor
  const osmData = await loadOrFetchOverpass();
  const osmByKel = new Map();
  for (const k of admMap.keys()) osmByKel.set(k, []);

  for (const el of osmData.elements || []) {
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !isValidBogorBounds(lon, lat)) continue;
    for (const [k, obj] of admMap.entries()) {
      if (pointInGeometry([lon, lat], obj.feat.geometry, obj.bbox)) {
        osmByKel.get(k).push({
          id: `${el.type}/${el.id}`,
          lat,
          lon,
          tags: el.tags || {},
        });
        break;
      }
    }
  }

  // 4. Indeks segmen jalan lokal per kelurahan
  const kelRoads = new Map();
  for (const [k, kelObj] of admMap.entries()) {
    const rMap = new Map(); // roadName -> Array<Array<[lng,lat]>>
    for (const road of jalanGeo.features) {
      const rName = (road.properties?.nama_jalan || '').trim();
      if (!rName || road.geometry?.type !== 'LineString') continue;
      const coords = road.geometry.coordinates;
      // Kumpulkan sub-segmen yang titiknya berada di dalam poligon kelurahan
      const subSegments = [];
      let cur = [];
      for (let i = 0; i < coords.length; i++) {
        const pt = coords[i];
        const inKel = pointInGeometry(pt, kelObj.feat.geometry, kelObj.bbox);
        if (inKel) {
          cur.push(pt);
        } else {
          // Cek titik tengah segmen jika garis melintasi poligon
          if (i > 0) {
            const prev = coords[i - 1];
            const mid = [(prev[0] + pt[0]) / 2, (prev[1] + pt[1]) / 2];
            if (pointInGeometry(mid, kelObj.feat.geometry, kelObj.bbox)) {
              cur.push(mid);
            }
          }
          if (cur.length >= 2) subSegments.push(cur);
          else if (cur.length === 1 && i > 0) {
            // Gunakan midpoint ke titik sebelumnya agar jadi segmen valid
            const prev = coords[i - 1];
            const mid = [(prev[0] + cur[0][0]) / 2, (prev[1] + cur[0][1]) / 2];
            if (pointInGeometry(mid, kelObj.feat.geometry, kelObj.bbox)) {
              subSegments.push([mid, cur[0]]);
            }
          }
          cur = [];
        }
      }
      if (cur.length >= 2) subSegments.push(cur);
      else if (cur.length === 1) {
        subSegments.push([cur[0], cur[0]]);
      }

      if (subSegments.length > 0) {
        if (!rMap.has(rName)) rMap.set(rName, []);
        rMap.get(rName).push(...subSegments);
      }
    }
    kelRoads.set(k, rMap);
  }

  // 5. Jalankan Pipeline hanya pada 831 record bertanda TAG_KELURAHAN
  const nominatimCache = loadNominatimCache();
  let newNominatimRequests = 0;

  const audit = {
    timestamp: new Date().toISOString(),
    total_records: umkmGeo.features.length,
    preserved_precise_initial: 0,
    target_approx_initial: 0,
    upgraded_exact_poi: 0,
    upgraded_exact_building: 0,
    upgraded_road_local: 0,
    upgraded_road_nominatim: 0,
    kept_kelurahan_unchanged: 0,
    rejected_outside_polygon: 0,
    records: [],
  };

  const outFeatures = [];

  for (const feat of umkmGeo.features) {
    const props = feat.properties || {};
    const src = String(props.source || '');

    // GUARDRAIL 1: Jangan sentuh 394 record yang sudah presisi
    if (!src.toLowerCase().includes(TAG_KELURAHAN)) {
      audit.preserved_precise_initial++;
      outFeatures.push(feat);
      continue;
    }

    audit.target_approx_initial++;
    const k = regionKey(props.kelurahan);
    const kelObj = admMap.get(k);
    if (!kelObj) {
      audit.kept_kelurahan_unchanged++;
      outFeatures.push(feat);
      continue;
    }

    const oldLng = Number(feat.geometry?.coordinates?.[0] ?? props.longitude);
    const oldLat = Number(feat.geometry?.coordinates?.[1] ?? props.latitude);
    const extracted = extractStreetCandidates(props.alamat, props.kelurahan, props.kecamatan);
    const houseNo = extractHouseNumber(props.alamat);

    let chosen = null;

    // ------------------------------------------------------------------------
    // LANGKAH A: Overpass OSM POI & Bangunan Eksak di Kelurahan yang Sama
    // ------------------------------------------------------------------------
    const pois = osmByKel.get(k) || [];
    const uNorm = normIndoText(props.nama_umkm);
    const uTokens = uNorm.split(' ').filter((t) => t.length >= 2);
    const uDistinct = uTokens.filter((t) => !GENERIC_BIZ_WORDS.has(t) && t.length >= 3);

    let bestPoi = null;
    let bestHouse = null;

    for (const poi of pois) {
      if (!isValidBogorBounds(poi.lon, poi.lat)) continue;
      if (!pointInGeometry([poi.lon, poi.lat], kelObj.feat.geometry, kelObj.bbox)) continue;

      const amenity = poi.tags.amenity || '';
      const skipGenericFacility = ['mosque', 'place_of_worship', 'school', 'kindergarten', 'hospital', 'police', 'fire_station'].includes(amenity);

      // A1. Cek kecocokan nama POI gerai
      const pName = poi.tags.name || '';
      if (pName && !skipGenericFacility) {
        const pNorm = normIndoText(pName);
        const pTokens = pNorm.split(' ').filter((t) => t.length >= 2);
        const pDistinct = pTokens.filter((t) => !GENERIC_BIZ_WORDS.has(t) && t.length >= 3);
        const sharedAll = uTokens.filter((t) => pTokens.includes(t));
        const sharedDistinct = uDistinct.filter((t) => pDistinct.includes(t));
        const jaccard = sharedAll.length / Math.max(1, new Set([...uTokens, ...pTokens]).size);

        const exactName = uNorm === pNorm && uNorm.length >= 5 && (uDistinct.length >= 1 || uTokens.length >= 2);
        const osmStreetNorm = normalizeRoadName(poi.tags['addr:street'] || '');
        const streetCorroborated =
          osmStreetNorm.length >= 4 &&
          extracted.some((c) => isRoadNameMatch(c.name, osmStreetNorm).ok);

        let score = 0;
        if (exactName) score = 1.0;
        else if (jaccard >= 0.72 && sharedDistinct.length >= 1 && sharedAll.length >= 2) score = jaccard;
        else if (streetCorroborated && sharedDistinct.length >= 1 && jaccard >= 0.5) score = jaccard + 0.15;

        if (score >= 0.72 && (!bestPoi || score > bestPoi.score)) {
          bestPoi = { poi, score, exactName };
        }
      }

      // A2. Cek kecocokan alamat eksak addr:street + addr:housenumber
      const osmHouse = (poi.tags['addr:housenumber'] || '').toLowerCase().trim();
      const osmStreet = normalizeRoadName(poi.tags['addr:street'] || '');
      if (houseNo && osmHouse && osmHouse === houseNo && osmStreet.length >= 4) {
        const addrPreKel = normIndoText((props.alamat || '').split(/\b(?:kel\.?|kelurahan|kec\.?|kecamatan|kota\s+bogor)\b/i)[0]);
        const streetMatched =
          extracted.some((c) => isRoadNameMatch(c.name, osmStreet).ok) ||
          addrPreKel.includes(osmStreet);
        if (streetMatched && !bestHouse) {
          bestHouse = { poi, osmStreet, osmHouse };
        }
      }
    }

    if (bestPoi) {
      chosen = {
        level: 'EXACT_POI',
        lng: round6(bestPoi.poi.lon),
        lat: round6(bestPoi.poi.lat),
        source: updateSourcePoi(src, 'Presisi POI OpenStreetMap'),
        detail: `OSM ${bestPoi.poi.id} "${bestPoi.poi.tags.name}" (score=${bestPoi.score.toFixed(2)})`,
      };
    } else if (bestHouse) {
      chosen = {
        level: 'EXACT_BUILDING',
        lng: round6(bestHouse.poi.lon),
        lat: round6(bestHouse.poi.lat),
        source: updateSourcePoi(src, 'Presisi Bangunan OpenStreetMap'),
        detail: `OSM ${bestHouse.poi.id} "${bestHouse.osmStreet} No. ${bestHouse.osmHouse}"`,
      };
    }

    // ------------------------------------------------------------------------
    // LANGKAH B: Pencocokan Jalan Lokal (`jalan_kota_bogor_final.geojson`)
    // ------------------------------------------------------------------------
    if (!chosen) {
      const rMap = kelRoads.get(k) || new Map();
      let bestRoad = null;

      // B1. Cocokkan hasil ekstraksi Jl./Jln./Jalan/Gg./Gang
      for (const cand of extracted) {
        for (const [origName, segs] of rMap.entries()) {
          const rn = normalizeRoadName(origName);
          const match = isRoadNameMatch(cand.name, rn);
          if (match.ok && (!bestRoad || match.score > bestRoad.score)) {
            bestRoad = { origName, segs, score: match.score, method: `${match.method}:${cand.name}` };
          }
        }
        if (bestRoad && bestRoad.score >= 0.96) break;
      }

      // B2. Alamat tanpa "Jl." yang eksplisit menyebut nama ruas jalan unik di kelurahan (mis. "Sukasari 1 RT.03", "Cifor", "Cilendek Indah")
      if (!bestRoad) {
        const addrPreKel = normIndoText((props.alamat || '').split(/\b(?:kel\.?|kelurahan|kec\.?|kecamatan|kota\s+bogor|jawa\s+barat)\b/i)[0]);
        const kelNorm = normIndoText(normalizeRegionString(props.kelurahan));
        const kecNorm = normIndoText(normalizeRegionString(props.kecamatan));

        for (const [origName, segs] of rMap.entries()) {
          const rn = normalizeRoadName(origName);
          if (rn.length < 5) continue;
          // Jangan pernah cocokkan nama kelurahan/kecamatan telanjang (mis. "cilendek timur" -> "cilendek")
          if (kelNorm === rn || kelNorm.includes(rn) || kecNorm.includes(rn)) continue;
          const esc = rn.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const wordRe = new RegExp(`(^|\\s)${esc}(\\s|$)`);
          const complexPrefixRe = new RegExp(`\\b(perum|perumahan|taman|komplek|kompleks|cluster|villa|vila|griya|graha|bukit|regency|residence)\\s+${esc}(\\s|$)`);
          if (wordRe.test(addrPreKel) && !complexPrefixRe.test(addrPreKel)) {
            // Pastikan tidak bertabrakan dengan nomor sub-jalan berbeda (mis. "sukasari 3" tidak cocok ke "sukasari 1")
            const addrNums = extractNumbersSignature(addrPreKel.replace(/\b(rt|rw|no|nomor|nmr|blok)\s*\d+[a-z]?/g, ''));
            const roadNums = extractNumbersSignature(rn);
            if (roadNums && addrNums !== roadNums && !addrPreKel.includes(rn)) continue;

            const score = 0.85 + Math.min(0.10, rn.length / 200);
            if (!bestRoad || score > bestRoad.score) {
              bestRoad = { origName, segs, score, method: `unprefixed:${rn}` };
            }
          }
        }
      }

      if (bestRoad) {
        const pt = pickPointOnRoadSegments(bestRoad.segs, props.id_umkm, kelObj);
        if (pt) {
          chosen = {
            level: 'ROAD_LOCAL',
            lng: pt[0],
            lat: pt[1],
            source: updateSourceRoad(src, 'Ruas Jalan RBI/OSM'),
            detail: `Lokal "${bestRoad.origName}" (${bestRoad.method})`,
          };
        } else {
          audit.rejected_outside_polygon++;
        }
      }
    }

    // ------------------------------------------------------------------------
    // LANGKAH C: Nominatim Terarah untuk Sisa Record dengan Nama Jalan Jelas
    // ------------------------------------------------------------------------
    if (!chosen && !SKIP_NOMINATIM && extracted.length > 0) {
      for (const cand of extracted) {
        // Bentuk nama jalan standar OSM ("Jalan ..." atau "Gang ...")
        const cleanRaw = cand.raw
          .replace(/\.([a-zA-Z])/g, '. $1')
          .replace(/\s+/g, ' ')
          .replace(/\.+$/, '')
          .trim();
        const streetBase =
          cand.type === 'jalan'
            ? (/^jalan\s+/i.test(cleanRaw) ? cleanRaw : `Jalan ${cleanRaw}`)
            : cleanRaw;
        const queriesToTry = [];
        if (houseNo && cand.type === 'jalan') {
          queriesToTry.push({ query: `${houseNo} ${streetBase}`, hasHouseAttempt: true });
        }
        queriesToTry.push({ query: streetBase, hasHouseAttempt: false });
        // Jika ada ejaan "mesjid", siapkan cadangan "masjid"
        if (/\bmesjid\b/i.test(streetBase)) {
          queriesToTry.push({ query: streetBase.replace(/\bmesjid\b/gi, 'Masjid'), hasHouseAttempt: false });
        }
        // Jika ada angka Romawi (I..V), siapkan cadangan angka Arab
        const arabicVariant = streetBase
          .replace(/\bIII\b/gi, '3')
          .replace(/\bII\b/gi, '2')
          .replace(/\bIV\b/gi, '4')
          .replace(/\bV\b/gi, '5')
          .replace(/\bI\b/gi, '1');
        if (arabicVariant !== streetBase) {
          queriesToTry.push({ query: arabicVariant, hasHouseAttempt: false });
        }

        for (const qItem of queriesToTry) {
          try {
            const { results, fromCache } = await queryNominatimStructured(qItem.query, nominatimCache);
            if (!fromCache) {
              newNominatimRequests++;
              if (newNominatimRequests % 10 === 0) {
                saveNominatimCache(nominatimCache);
              }
            }

            if (!Array.isArray(results) || results.length === 0) continue;

            for (const hit of results) {
              const hLat = round6(Number(hit.lat));
              const hLon = round6(Number(hit.lon));
              if (!isValidBogorBounds(hLon, hLat)) continue;
              if (!pointInGeometry([hLon, hLat], kelObj.feat.geometry, kelObj.bbox)) {
                audit.rejected_outside_polygon++;
                continue;
              }

              const hitRoad = normalizeRoadName(hit.address?.road || hit.name || '');
              if (!hitRoad || !isRoadNameMatch(cand.name, hitRoad).ok) continue;

              const hitHouse = (hit.address?.house_number || '').toLowerCase().trim();
              if (houseNo && hitHouse && hitHouse === houseNo) {
                chosen = {
                  level: 'EXACT_BUILDING',
                  lng: hLon,
                  lat: hLat,
                  source: updateSourcePoi(src, 'Presisi Bangunan OpenStreetMap Nominatim'),
                  detail: `Nominatim house "${hit.address?.road} No. ${hitHouse}"`,
                };
                break;
              }

              const isHighwayOrRoad =
                hit.class === 'highway' ||
                (Boolean(hit.address?.road) && !['suburb', 'neighbourhood', 'village', 'city'].includes(hit.addresstype));

              if (isHighwayOrRoad) {
                chosen = {
                  level: 'ROAD_NOMINATIM',
                  lng: hLon,
                  lat: hLat,
                  source: updateSourceRoad(src, 'Ruas Jalan OpenStreetMap Nominatim'),
                  detail: `Nominatim road "${hit.address?.road || hit.display_name?.split(',')[0]}"`,
                };
                break;
              }
            }

            if (chosen) break;
          } catch (err) {
            console.warn(`[Nominatim] Warning for ${props.id_umkm} (${qItem.query}): ${err.message}`);
          }
        }
        if (chosen) break;
      }
    }

    if (chosen) {
      // Validasi final mutlak Point-in-Polygon & BOGOR_BOUNDS sebelum commit
      if (!isValidBogorBounds(chosen.lng, chosen.lat) || !pointInGeometry([chosen.lng, chosen.lat], kelObj.feat.geometry, kelObj.bbox)) {
        audit.rejected_outside_polygon++;
        audit.kept_kelurahan_unchanged++;
        outFeatures.push(feat);
        continue;
      }

      if (chosen.level === 'EXACT_POI') audit.upgraded_exact_poi++;
      else if (chosen.level === 'EXACT_BUILDING') audit.upgraded_exact_building++;
      else if (chosen.level === 'ROAD_LOCAL') audit.upgraded_road_local++;
      else if (chosen.level === 'ROAD_NOMINATIM') audit.upgraded_road_nominatim++;

      const movedMeters = Math.round(haversineMeters(oldLat, oldLng, chosen.lat, chosen.lng));
      audit.records.push({
        id_umkm: props.id_umkm,
        nama_umkm: props.nama_umkm,
        kelurahan: normalizeRegionString(props.kelurahan),
        alamat: props.alamat,
        level: chosen.level,
        detail: chosen.detail,
        old_coords: [oldLat, oldLng],
        new_coords: [chosen.lat, chosen.lng],
        moved_meters: movedMeters,
        new_source: chosen.source,
      });

      const updatedFeat = {
        ...feat,
        geometry: {
          type: 'Point',
          coordinates: [chosen.lng, chosen.lat],
        },
        properties: {
          ...props,
          latitude: chosen.lat,
          longitude: chosen.lng,
          source: chosen.source,
        },
      };
      outFeatures.push(updatedFeat);
    } else {
      audit.kept_kelurahan_unchanged++;
      outFeatures.push(feat);
    }
  }

  saveNominatimCache(nominatimCache);

  // Verifikasi semua invarian dataset sebelum menulis!
  const kecCounts = {};
  const katCounts = {};
  for (const f of outFeatures) {
    const kec = normalizeRegionString(f.properties.kecamatan);
    const kat = f.properties.kategori;
    kecCounts[kec] = (kecCounts[kec] || 0) + 1;
    katCounts[kat] = (katCounts[kat] || 0) + 1;
  }
  const expectedKec = {
    'Bogor Barat': 342,
    'Tanah Sareal': 255,
    'Bogor Utara': 244,
    'Bogor Selatan': 180,
    'Bogor Tengah': 116,
    'Bogor Timur': 88,
  };
  const expectedKat = { Kuliner: 971, Fashion: 99, Kerajinan: 69, Jasa: 59, Teknologi: 27 };
  if (outFeatures.length !== 1225) throw new Error(`Invarian total gagal: ${outFeatures.length}`);
  for (const [k, v] of Object.entries(expectedKec)) {
    if (kecCounts[k] !== v) throw new Error(`Invarian kecamatan ${k} gagal: ${kecCounts[k]} !== ${v}`);
  }
  for (const [k, v] of Object.entries(expectedKat)) {
    if (katCounts[k] !== v) throw new Error(`Invarian kategori ${k} gagal: ${katCounts[k]} !== ${v}`);
  }

  fs.mkdirSync(path.dirname(REPORT_PATH), { recursive: true });
  fs.writeFileSync(REPORT_PATH, JSON.stringify(audit, null, 2), 'utf8');

  if (!DRY_RUN) {
    const outGeo = { ...umkmGeo, features: outFeatures };
    fs.writeFileSync(UMKM_PATH, JSON.stringify(outGeo, null, 2) + '\n', 'utf8');
    console.log(`[Write] Dataset diperbarui di ${UMKM_PATH}`);
  }

  console.log('\n=== RINGKASAN AUDIT ===');
  console.log({
    total_records: audit.total_records,
    preserved_precise_initial: audit.preserved_precise_initial,
    target_approx_initial: audit.target_approx_initial,
    upgraded_exact_poi: audit.upgraded_exact_poi,
    upgraded_exact_building: audit.upgraded_exact_building,
    upgraded_road_local: audit.upgraded_road_local,
    upgraded_road_nominatim: audit.upgraded_road_nominatim,
    kept_kelurahan_unchanged: audit.kept_kelurahan_unchanged,
    rejected_outside_polygon: audit.rejected_outside_polygon,
    new_nominatim_http_requests: newNominatimRequests,
  });
  console.log(`Audit report disimpan ke ${REPORT_PATH}`);
}

main().catch((err) => {
  console.error('FATAL:', err);
  process.exit(1);
});
