import { notFound } from "next/navigation";

/**
 * Halaman /dev/* hanya untuk pengujian lokal (PRD NFR-14).
 * Pada build produksi seluruh rute di bawah /dev mengembalikan 404.
 */
export default function DevLayout({ children }: { children: React.ReactNode }) {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <>{children}</>;
}
