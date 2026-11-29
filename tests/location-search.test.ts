import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  buildJalanSearchEntries,
  buildSekolahSearchEntries,
  buildWilayahSearchEntries,
  computePolygonInteriorPoint,
  extractOuterRings,
  isPointInPolygonRings,
  searchLocations,
} from "../src/lib/locationSearch.ts";
import type { JalanLine, SekolahPoint } from "../src/lib/proximity.ts";

test("locationSearch — Bogor administrative, road, and school search index", async (t) => {
  const wilayahPath = path.resolve("public/data/ADMINISTRASIDESA_AR_25K_KotaBogor.geojson");
  const jalanPath = path.resolve("public/data/jalan_kota_bogor_final.geojson");
  const sekolahPath = path.resolve("public/data/sekolah_kota_bogor_final.geojson");

  const wilayahGeo = JSON.parse(fs.readFileSync(wilayahPath, "utf8"));
  const jalanGeo = JSON.parse(fs.readFileSync(jalanPath, "utf8"));
  const sekolahGeo = JSON.parse(fs.readFileSync(sekolahPath, "utf8"));

  const bogorRings = extractOuterRings(wilayahGeo);
  const wilayahEntries = buildWilayahSearchEntries(wilayahGeo);

  await t.test("builds all 6 Kecamatan and 68 Kelurahan entries strictly inside Kota Bogor", () => {
    const kecamatan = wilayahEntries.filter((e) => e.type === "kecamatan");
    const kelurahan = wilayahEntries.filter((e) => e.type === "kelurahan");

    assert.equal(kecamatan.length, 6, "Harus tepat 6 Kecamatan");
    assert.equal(kelurahan.length, 68, "Harus tepat 68 Kelurahan");

    for (const entry of wilayahEntries) {
      assert.ok(
        isPointInPolygonRings(entry.lat, entry.lng, bogorRings),
        `Koordinat ${entry.label} (${entry.lat}, ${entry.lng}) harus di dalam poligon Kota Bogor`
      );
    }
  });

  await t.test("computePolygonInteriorPoint handles non-convex C-shaped polygon", () => {
    // Non-convex C-shape where bounding box center falls inside the hollow gap
    const cRing: number[][] = [
      [0, 0],
      [10, 0],
      [10, 2],
      [2, 2],
      [2, 8],
      [10, 8],
      [10, 10],
      [0, 10],
      [0, 0],
    ];
    const point = computePolygonInteriorPoint([cRing]);
    assert.ok(point);
    assert.equal(isPointInPolygonRings(point.lat, point.lng, [cRing]), true);
  });

  await t.test("builds road and school entries and ranks queries accurately", () => {
    const jalanLines: JalanLine[] = [];
    for (const f of jalanGeo.features ?? []) {
      const g = f.geometry;
      const parts = g?.type === "LineString" ? [g.coordinates] : g?.type === "MultiLineString" ? g.coordinates : [];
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
        jalanLines.push({
          id: String(p.id_jalan ?? jalanLines.length),
          nama: p.nama_jalan ? String(p.nama_jalan) : null,
          kelas: p.kelas_jalan ? String(p.kelas_jalan) : null,
          coords,
          minLng,
          minLat,
          maxLng,
          maxLat,
        });
      }
    }

    const sekolahPoints: SekolahPoint[] = (sekolahGeo.features ?? []).map(
      (f: { geometry: { coordinates: [number, number] }; properties: Record<string, unknown> }, i: number) => ({
        id: String(f.properties?.id_sekolah ?? i),
        nama: String(f.properties?.nama_sekolah ?? ""),
        jenis: f.properties?.jenis ? String(f.properties.jenis) : null,
        lat: f.geometry.coordinates[1],
        lng: f.geometry.coordinates[0],
      })
    );

    const jalanEntries = buildJalanSearchEntries(jalanLines);
    const sekolahEntries = buildSekolahSearchEntries(sekolahPoints);
    const allEntries = [...wilayahEntries, ...jalanEntries, ...sekolahEntries];

    assert.ok(jalanEntries.length > 500);
    assert.ok(sekolahEntries.length > 500);

    // Empty query returns the 6 Kecamatan quick shortcuts
    const defaultResults = searchLocations(allEntries, "", 8);
    assert.equal(defaultResults.length, 6);
    assert.ok(defaultResults.every((r) => r.type === "kecamatan"));

    // Exact/prefix query prioritizes Kelurahan / Kecamatan
    const bantar = searchLocations(allEntries, "Bantarjati", 8);
    assert.ok(bantar.length > 0);
    assert.equal(bantar[0].label, "Bantarjati");
    assert.equal(bantar[0].type, "kelurahan");

    // Road query finds Pajajaran
    const pajajaran = searchLocations(allEntries, "Jalan Raya Pajajaran", 8);
    assert.ok(pajajaran.some((r) => r.type === "jalan" && r.label.includes("Pajajaran")));
  });
});
