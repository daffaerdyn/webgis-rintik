"use client";

import React from "react";
import { Info, Star } from "lucide-react";
import type { UmkmItem } from "./MapPengunjungUI";
import { DATA_TIDAK_TERSEDIA, formatSumber, isKoordinatKelurahan, isKoordinatRuasJalan } from "@/lib/umkmData";

/**
 * Atribut detail UMKM (PRD FR-06). Atribut kosong ditampilkan jujur sebagai
 * "Data tidak tersedia" — tidak pernah diisi nilai perkiraan (BR-04, AC-05, AC-21).
 */

function Field({ label, value, mono = false }: { label: string; value?: string | null; mono?: boolean }) {
  const empty = !value;
  return (
    <div>
      <span className="font-bold text-[var(--ink-muted)] text-xs sm:text-sm block">{label}</span>
      <p
        className={`mt-0.5 text-xs sm:text-sm leading-relaxed ${
          empty ? "text-[var(--ink-muted)] italic" : "text-[var(--ink-secondary)]"
        } ${mono && !empty ? "font-mono" : ""}`}
      >
        {value || DATA_TIDAK_TERSEDIA}
      </p>
    </div>
  );
}

/** Baris ringkas rating · harga di bawah judul. */
export function UmkmRatingHarga({ umkm }: { umkm: UmkmItem }) {
  return (
    <div className="flex items-center gap-2 mt-1.5 text-xs sm:text-sm text-[var(--ink-muted)]">
      <span className="font-semibold flex items-center gap-1 text-[var(--ink-primary)]">
        <Star className="w-4 h-4 fill-[var(--brand-orange)] text-[var(--brand-orange)]" />
        <span>{umkm.rating != null ? umkm.rating.toFixed(1) : "Rating tidak tersedia"}</span>
      </span>
      <span>·</span>
      <span>{umkm.range_harga || "Harga tidak tersedia"}</span>
    </div>
  );
}

export default function UmkmDetailFields({ umkm }: { umkm: UmkmItem }) {
  const wilayah = [umkm.kelurahan, umkm.kecamatan].filter(Boolean).join(", ");
  const ruasJalanLevel = isKoordinatRuasJalan(umkm.source);
  const kelurahanLevel = isKoordinatKelurahan(umkm.source);

  return (
    <>
      <div className="space-y-3.5 text-sm">
        <Field label="Deskripsi Produk" value={umkm.deskripsi_produk} />
        <Field label="Alamat" value={umkm.alamat} />
        <Field label="Kelurahan / Kecamatan" value={wilayah || null} />
        <Field
          label="Koordinat"
          value={`${umkm.latitude.toFixed(6)}, ${umkm.longitude.toFixed(6)}`}
          mono
        />
        <Field label="Sumber Data" value={umkm.source ? formatSumber(umkm.source) : null} />
      </div>

      <div className="p-3 rounded-xl bg-[var(--color-bg)] border border-[var(--color-primary)] text-[var(--ink-primary)] text-xs sm:text-sm flex gap-2.5">
        <Info className="w-4 h-4 text-[var(--brand-orange)] shrink-0 mt-0.5" />
        <span>
          {ruasJalanLevel
            ? "Koordinat UMKM ini diperbaiki ke ruas jalan sesuai alamat, bukan titik presisi gerai. Jarak bersifat perkiraan."
            : kelurahanLevel
              ? "Koordinat UMKM ini diperbaiki ke tingkat kelurahan, bukan titik presisi gerai. Jarak bersifat perkiraan."
              : "Koordinat mengikuti sumber data di atas."}
        </span>
      </div>
    </>
  );
}
