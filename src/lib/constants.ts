// Warna kategori sesuai desain terkunci RINTIK (DESIGN.md)
export interface KategoriConfig {
    id: string;
    nama: string;
    warna: string;       // Hex token dari DESIGN.md
    warnaBg: string;     // Soft background tint
    warnaBorder: string; // Border stroke
    icon: string;        // Lucide icon name
}

export const KATEGORI_RINTIK: Record<string, KategoriConfig> = {
    Kuliner:   { id: "Kuliner",   nama: "Kuliner",   warna: "#E11D74", warnaBg: "rgba(225, 29, 116, 0.1)",  warnaBorder: "#E11D74", icon: "Utensils" },
    Fashion:   { id: "Fashion",   nama: "Fashion",   warna: "#0EA5E9", warnaBg: "rgba(14, 165, 233, 0.12)", warnaBorder: "#0EA5E9", icon: "Shirt" },
    Jasa:      { id: "Jasa",      nama: "Jasa",      warna: "#000000", warnaBg: "rgba(0, 0, 0, 0.08)",       warnaBorder: "#000000", icon: "Briefcase" },
    Kerajinan: { id: "Kerajinan", nama: "Kerajinan", warna: "#2E8B3C", warnaBg: "rgba(46, 139, 60, 0.1)",   warnaBorder: "#2E8B3C", icon: "Palette" },
    Teknologi: { id: "Teknologi", nama: "Teknologi", warna: "#2538B8", warnaBg: "rgba(37, 56, 184, 0.1)",   warnaBorder: "#2538B8", icon: "Cpu" },
};

export const KATEGORI_WARNA: Record<string, { fill: string; stroke: string }> = {
    Kuliner:   { fill: "#E11D74", stroke: "#A01452" },
    Fashion:   { fill: "#0EA5E9", stroke: "#0284C7" },
    Jasa:      { fill: "#000000", stroke: "#333333" },
    Kerajinan: { fill: "#2E8B3C", stroke: "#1E6028" },
    Teknologi: { fill: "#2538B8", stroke: "#1A2885" },
};

// Statistik Sebaran UMKM per Kecamatan — dihitung dari master_umkm_final_update.geojson
// (dataset final 1.225 UMKM, dikumpulkan 23 Sep 2026; PRD 10.1a). Persentase dibulatkan.
// Dipakai sebagai angka statis landing page. Peta menghitung ulang secara dinamis dari data yang dimuat.
export interface DistrictStat {
    nama: string;
    jumlah: number;
    persentase: number;
    warna: string;
}

export const STATISTIK_KECAMATAN_RINTIK: DistrictStat[] = [
    { nama: "Bogor Barat",   jumlah: 342, persentase: 28, warna: "#C62828" },
    { nama: "Tanah Sareal",  jumlah: 255, persentase: 21, warna: "#DB2777" },
    { nama: "Bogor Utara",   jumlah: 244, persentase: 20, warna: "#C026D3" },
    { nama: "Bogor Selatan", jumlah: 180, persentase: 15, warna: "#9333EA" },
    { nama: "Bogor Tengah",  jumlah: 116, persentase: 9,  warna: "#A855F7" },
    { nama: "Bogor Timur",   jumlah: 88,  persentase: 7,  warna: "#C084FC" },
];

export const TOTAL_UMKM_VALID = 1225;
export const TOTAL_KECAMATAN_VALID = 6;
export const TOTAL_KELURAHAN_VALID = 68;
export const TANGGAL_VALIDASI_DATASET = "23 Sep 2026";
/** Jumlah kelurahan yang memiliki minimal satu UMKM (65 dari 68). */
export const TOTAL_KELURAHAN_BER_UMKM = 65;

/** Lima kategori resmi RINTIK (PRD 10.2). */
export const KATEGORI_VALID = ["Kuliner", "Jasa", "Teknologi", "Kerajinan", "Fashion"];

/** Bounding box longgar Kota Bogor untuk validasi koordinat dasar (validasi presisi memakai poligon batas). */
export const BOGOR_BOUNDS = {
    minLat: -6.70,
    maxLat: -6.48,
    minLng: 106.70,
    maxLng: 106.88,
};

// Normalisasi Nama Kecamatan & Kelurahan
export const NORMALISASI_WILAYAH: Record<string, string> = {
    "Tanahsareal": "Tanah Sareal",
    "Baranagsiang": "Baranangsiang",
    "Tegalega": "Tegallega",
    "Kebonkalapa": "Kebon Kelapa",
    "Babakanpasar": "Babakan Pasar",
    "Pasirjaya": "Pasir Jaya",
    "Pasirkuda": "Pasir Kuda",
    "Pasirmulya": "Pasir Mulya",
    "Balumbangjaya": "Balumbang Jaya",
    "Sindangbarang": "Sindang Barang",
    "Curugmekar": "Curug Mekar",
    "Gunungbatu": "Gunung Batu",
    "Kebonpedes": "Kebon Pedes",
    "Tegalgundil": "Tegal Gundil",
    "Situgede": "Situ Gede",
};

/**
 * Normalisasi nama wilayah (Kecamatan / Kelurahan) untuk mengatasi variasi spasi & typo dalam GeoJSON
 */
export function normalizeRegionString(name?: string | null): string {
    if (!name) return "";
    const trimmed = name.trim();
    if (NORMALISASI_WILAYAH[trimmed]) return NORMALISASI_WILAYAH[trimmed];
    const stripped = trimmed.toLowerCase().replace(/[^a-z0-9]/g, "");
    for (const [key, val] of Object.entries(NORMALISASI_WILAYAH)) {
        if (key.toLowerCase().replace(/[^a-z0-9]/g, "") === stripped) {
            return val;
        }
    }
    return trimmed;
}

/**
 * Mencocokkan nama wilayah (Kecamatan / Kelurahan) secara toleran terhadap spasi, huruf besar/kecil, dan ejaan
 */
export function isRegionMatch(regionInDb?: string | null, selectedRegion?: string | null): boolean {
    if (!regionInDb || !selectedRegion) return false;
    if (selectedRegion === "Semua") return true;
    const normDb = normalizeRegionString(regionInDb).toLowerCase().replace(/[^a-z0-9]/g, "");
    const normSel = normalizeRegionString(selectedRegion).toLowerCase().replace(/[^a-z0-9]/g, "");
    return normDb === normSel || normDb.includes(normSel) || normSel.includes(normDb);
}

// Daftar 6 Kecamatan dan Kelurahan di Kota Bogor
export const KECAMATAN_KELURAHAN_BOGOR: Record<string, string[]> = {
    "Bogor Barat": [
        "Balumbang Jaya",
        "Bubulak",
        "Cilendek Barat",
        "Cilendek Timur",
        "Curug",
        "Curug Mekar",
        "Gunung Batu",
        "Loji",
        "Margajaya",
        "Menteng",
        "Pasir Jaya",
        "Pasir Kuda",
        "Pasir Mulya",
        "Semplak",
        "Sindang Barang",
        "Situ Gede",
    ],
    "Bogor Selatan": [
        "Batutulis",
        "Bojongkerta",
        "Bondongan",
        "Cikaret",
        "Cipaku",
        "Empang",
        "Genteng",
        "Harjasari",
        "Kertamaya",
        "Lawanggintung",
        "Muarasari",
        "Mulyaharja",
        "Pakuan",
        "Pamoyanan",
        "Rancamaya",
        "Ranggamekar",
    ],
    "Bogor Tengah": [
        "Babakan",
        "Babakan Pasar",
        "Cibogor",
        "Ciwaringin",
        "Gudang",
        "Kebon Kelapa",
        "Pabaton",
        "Paledang",
        "Panaragan",
        "Sempur",
        "Tegallega",
    ],
    "Bogor Timur": [
        "Baranangsiang",
        "Katulampa",
        "Sindangrasa",
        "Sindangsari",
        "Sukasari",
        "Tajur",
    ],
    "Bogor Utara": [
        "Bantarjati",
        "Cibuluh",
        "Ciluar",
        "Cimahpar",
        "Ciparigi",
        "Kedunghalang",
        "Tanah Baru",
        "Tegal Gundil",
    ],
    "Tanah Sareal": [
        "Cibadak",
        "Kayumanis",
        "Kebon Pedes",
        "Kedungbadak",
        "Kedungjaya",
        "Kedungwaringin",
        "Kencana",
        "Mekarwangi",
        "Sukadamai",
        "Sukaresmi",
        "Tanah Sareal",
    ],
};

export const DAFTAR_KECAMATAN = Object.keys(KECAMATAN_KELURAHAN_BOGOR);
