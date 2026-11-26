import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
  parsePriceRange,
  matchesPriceFilter,
  matchesRatingFilter,
  compareUmkmItems,
} from "../src/lib/umkmFilters.ts";

test("umkmFilters — boundary checks for price and rating buckets", async (t) => {
  await t.test("parsePriceRange extracts min and max correctly", () => {
    assert.deepEqual(parsePriceRange("Rp 15.000 - Rp 45.000"), { min: 15000, max: 45000 });
    assert.deepEqual(parsePriceRange("Rp 5.000 - Rp 50.000"), { min: 5000, max: 50000 });
    assert.deepEqual(parsePriceRange(null), { min: 0, max: 0 });
  });

  await t.test("matchesPriceFilter partitions <=50.000, >50.000 - <100.000, >=100.000 accurately", () => {
    assert.equal(matchesPriceFilter("Rp 8.000 - Rp 22.000", "hemat"), true);
    assert.equal(matchesPriceFilter("Rp 20.000 - Rp 50.000", "hemat"), true);
    assert.equal(matchesPriceFilter("Rp 20.000 - Rp 50.000", "menengah"), false);
    assert.equal(matchesPriceFilter("Rp 15.000 - Rp 55.000", "menengah"), true);
    assert.equal(matchesPriceFilter("Rp 35.000 - Rp 95.000", "menengah"), true);
    assert.equal(matchesPriceFilter("Rp 30.000 - Rp 100.000", "menengah"), false);
    assert.equal(matchesPriceFilter("Rp 30.000 - Rp 100.000", "premium"), true);
    assert.equal(matchesPriceFilter("Rp 150.000 - Rp 750.000", "premium"), true);
    assert.equal(matchesPriceFilter(null, "all"), true);
    assert.equal(matchesPriceFilter(null, "hemat"), false);
  });

  await t.test("matchesRatingFilter partitions <4.7, 4.7, >4.7 accurately", () => {
    assert.equal(matchesRatingFilter(4.5, "below_4_7"), true);
    assert.equal(matchesRatingFilter(4.6, "below_4_7"), true);
    assert.equal(matchesRatingFilter(4.7, "below_4_7"), false);

    assert.equal(matchesRatingFilter(4.7, "equal_4_7"), true);
    assert.equal(matchesRatingFilter(4.6, "equal_4_7"), false);
    assert.equal(matchesRatingFilter(4.8, "equal_4_7"), false);

    assert.equal(matchesRatingFilter(4.8, "above_4_7"), true);
    assert.equal(matchesRatingFilter(4.9, "above_4_7"), true);
    assert.equal(matchesRatingFilter(4.7, "above_4_7"), false);

    assert.equal(matchesRatingFilter(null, "all"), true);
    assert.equal(matchesRatingFilter(null, "above_4_7"), false);
  });

  await t.test("partitions all 1,225 UMKM in master_umkm_final_update.geojson cleanly", () => {
    const geoPath = path.resolve("public/data/master_umkm_final_update.geojson");
    const raw = JSON.parse(fs.readFileSync(geoPath, "utf8"));
    const features = raw.features as Array<{ properties: { range_harga: string; rating: number } }>;
    assert.equal(features.length, 1225);

    let hemat = 0;
    let menengah = 0;
    let premium = 0;
    let below = 0;
    let equal = 0;
    let above = 0;

    for (const f of features) {
      const { range_harga, rating } = f.properties;
      const pMatch = [
        matchesPriceFilter(range_harga, "hemat"),
        matchesPriceFilter(range_harga, "menengah"),
        matchesPriceFilter(range_harga, "premium"),
      ];
      assert.equal(pMatch.filter(Boolean).length, 1, `Price should match exactly 1 bucket: ${range_harga}`);
      if (pMatch[0]) hemat++;
      if (pMatch[1]) menengah++;
      if (pMatch[2]) premium++;

      const rMatch = [
        matchesRatingFilter(rating, "below_4_7"),
        matchesRatingFilter(rating, "equal_4_7"),
        matchesRatingFilter(rating, "above_4_7"),
      ];
      assert.equal(rMatch.filter(Boolean).length, 1, `Rating should match exactly 1 bucket: ${rating}`);
      if (rMatch[0]) below++;
      if (rMatch[1]) equal++;
      if (rMatch[2]) above++;
    }

    assert.equal(hemat + menengah + premium, 1225);
    assert.equal(below + equal + above, 1225);
    assert.equal(hemat, 737);
    assert.equal(menengah, 310);
    assert.equal(premium, 178);
    assert.equal(below, 498);
    assert.equal(equal, 324);
    assert.equal(above, 403);
  });

  await t.test("compareUmkmItems sorts by distance, rating, price, and combined criteria", () => {
    const sample = [
      { id: "A", range_harga: "Rp 30.000 - Rp 120.000", rating: 4.5, jarak_meter: 100 },
      { id: "B", range_harga: "Rp 10.000 - Rp 25.000", rating: 4.9, jarak_meter: 300 },
      { id: "C", range_harga: "Rp 15.000 - Rp 50.000", rating: 4.9, jarak_meter: 200 },
      { id: "D", range_harga: "Rp 10.000 - Rp 40.000", rating: 4.7, jarak_meter: 150 },
    ];

    // Normal: jarak terdekat
    assert.deepEqual(
      [...sample].sort((a, b) => compareUmkmItems(a, b, "none", "none")).map((x) => x.id),
      ["A", "D", "C", "B"]
    );

    // Harga naik (asc): min terendah, tie-break max terendah
    assert.deepEqual(
      [...sample].sort((a, b) => compareUmkmItems(a, b, "asc", "none")).map((x) => x.id),
      ["B", "D", "C", "A"]
    );

    // Harga turun (desc): max tertinggi
    assert.deepEqual(
      [...sample].sort((a, b) => compareUmkmItems(a, b, "desc", "none")).map((x) => x.id),
      ["A", "C", "D", "B"]
    );

    // Rating terbesar ke kecil (desc), tie-break jarak terdekat
    assert.deepEqual(
      [...sample].sort((a, b) => compareUmkmItems(a, b, "none", "desc")).map((x) => x.id),
      ["C", "B", "D", "A"]
    );

    // Rating kecil ke besar (asc)
    assert.deepEqual(
      [...sample].sort((a, b) => compareUmkmItems(a, b, "none", "asc")).map((x) => x.id),
      ["A", "D", "C", "B"]
    );

    // Gabungan Rating desc + Harga asc: B dan C sama-sama 4.9, B lebih murah (10k vs 15k)
    assert.deepEqual(
      [...sample].sort((a, b) => compareUmkmItems(a, b, "asc", "desc")).map((x) => x.id),
      ["B", "C", "D", "A"]
    );
  });
});
