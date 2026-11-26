import type { Metadata } from "next";
import CalonUsahaClient from "./CalonUsahaClient";

export const metadata: Metadata = {
  title: "Peta Analisis Lokasi Calon Usaha | RINTIK WebGIS Kota Bogor",
  description:
    "Riset kondisi spasial calon lokasi usaha UMKM Kota Bogor dalam 3 langkah terarah: buffer, UMKM sejenis, dan jarak ke jalan serta sekolah. Hasil berupa informasi pendukung.",
};

export default function CalonUsahaPage() {
  return (
    <main className="w-full h-[100dvh] overflow-hidden">
      <CalonUsahaClient />
    </main>
  );
}
