import fs from "fs";
import path from "path";
import zlib from "zlib";
import { DatabaseSync } from "node:sqlite";
import { PMTiles } from "pmtiles";
import { PbfReader, PbfWriter } from "pbf";

const inputPmtiles = process.argv[2];
const outputMbtiles = process.argv[3];

if (!inputPmtiles || !outputMbtiles) {
  console.error("Usage: node scripts/optimize-overture-bogor.mjs <input.pmtiles> <output.mbtiles>");
  process.exit(1);
}

function readMvtValue(pbf) {
  const end = pbf.readVarint() + pbf.pos;
  let val = null;
  while (pbf.pos < end) {
    const fieldVal = pbf.readVarint();
    const tag = fieldVal >> 3;
    if (tag === 1) val = pbf.readString();
    else if (tag === 2) val = pbf.readFloat();
    else if (tag === 3) val = pbf.readDouble();
    else if (tag === 4) val = pbf.readVarint(true);
    else if (tag === 5) val = pbf.readVarint();
    else if (tag === 6) val = pbf.readSVarint();
    else if (tag === 7) val = pbf.readBoolean();
    else pbf.skip(fieldVal);
  }
  return val;
}

/**
 * Menghapus layer building_part serta seluruh atribut metadata berat Overture
 * (sources, id, names, @geometry_source, dll), hanya mempertahankan geometri
 * dan properti `height` (dibulatkan integer) untuk efisiensi render WebGL.
 */
function slimBuildingMvt(rawBuffer) {
  const reader = new PbfReader(rawBuffer);
  const layersOut = [];

  while (reader.pos < reader.length) {
    const fieldVal = reader.readVarint();
    const tag = fieldVal >> 3;
    const wire = fieldVal & 7;

    if (tag === 3 && wire === 2) {
      const layerEnd = reader.readVarint() + reader.pos;
      let name = "";
      let version = 2;
      let extent = 4096;
      const keys = [];
      const values = [];
      const rawFeatures = [];

      while (reader.pos < layerEnd) {
        const lval = reader.readVarint();
        const ltag = lval >> 3;
        const lwire = lval & 7;
        if (ltag === 1 && lwire === 2) name = reader.readString();
        else if (ltag === 15 && lwire === 0) version = reader.readVarint();
        else if (ltag === 5 && lwire === 0) extent = reader.readVarint();
        else if (ltag === 3 && lwire === 2) keys.push(reader.readString());
        else if (ltag === 4 && lwire === 2) values.push(readMvtValue(reader));
        else if (ltag === 2 && lwire === 2) {
          const flen = reader.readVarint();
          rawFeatures.push(rawBuffer.subarray(reader.pos, reader.pos + flen));
          reader.pos += flen;
        } else {
          reader.skip(lval);
        }
      }

      if (name !== "building") continue;

      const heightKeyIdx = keys.indexOf("height");
      const outKeys = [];
      const outValues = [];
      const outValMap = new Map();
      const outFeatures = [];

      for (const fBuf of rawFeatures) {
        const fr = new PbfReader(fBuf);
        let fType = 3;
        let fGeomBytes = null;
        let fHeight = null;

        while (fr.pos < fr.length) {
          const fv = fr.readVarint();
          const ft = fv >> 3;
          const fw = fv & 7;
          if (ft === 3 && fw === 0) {
            fType = fr.readVarint();
          } else if (ft === 4 && fw === 2) {
            const glen = fr.readVarint();
            fGeomBytes = fBuf.subarray(fr.pos, fr.pos + glen);
            fr.pos += glen;
          } else if (ft === 2 && fw === 2 && heightKeyIdx !== -1) {
            const tEnd = fr.readVarint() + fr.pos;
            while (fr.pos < tEnd) {
              const k = fr.readVarint();
              const v = fr.readVarint();
              if (k === heightKeyIdx && typeof values[v] === "number" && values[v] > 0) {
                fHeight = Math.round(values[v]);
              }
            }
          } else {
            fr.skip(fv);
          }
        }

        if (!fGeomBytes) continue;

        const fw = new PbfWriter();
        if (fHeight !== null) {
          if (outKeys.length === 0) outKeys.push("height");
          let vIdx = outValMap.get(fHeight);
          if (vIdx === undefined) {
            vIdx = outValues.length;
            outValues.push(fHeight);
            outValMap.set(fHeight, vIdx);
          }
          fw.writePackedVarint(2, [0, vIdx]);
        }
        fw.writeVarintField(3, fType);
        fw.writeBytesField(4, fGeomBytes);
        outFeatures.push(fw.finish());
      }

      layersOut.push({
        name,
        version,
        extent,
        keys: outKeys,
        values: outValues,
        features: outFeatures,
      });
    } else {
      reader.skip(fieldVal);
    }
  }

  const tw = new PbfWriter();
  for (const layer of layersOut) {
    const lw = new PbfWriter();
    lw.writeVarintField(15, layer.version);
    lw.writeStringField(1, layer.name);
    for (const fb of layer.features) lw.writeBytesField(2, fb);
    for (const k of layer.keys) lw.writeStringField(3, k);
    for (const v of layer.values) {
      const vw = new PbfWriter();
      vw.writeVarintField(5, v);
      lw.writeBytesField(4, vw.finish());
    }
    lw.writeVarintField(5, layer.extent);
    tw.writeBytesField(3, lw.finish());
  }
  return Buffer.from(tw.finish());
}

const fileBuf = fs.readFileSync(inputPmtiles);
const pm = new PMTiles({
  getKey: () => inputPmtiles,
  getBytes: async (offset, length) => ({
    data: fileBuf.buffer.slice(fileBuf.byteOffset + offset, fileBuf.byteOffset + offset + length),
  }),
});

fs.mkdirSync(path.dirname(outputMbtiles), { recursive: true });
if (fs.existsSync(outputMbtiles)) fs.unlinkSync(outputMbtiles);

const db = new DatabaseSync(outputMbtiles);
db.exec(`
  CREATE TABLE metadata (name text, value text);
  CREATE TABLE tiles (zoom_level integer, tile_column integer, tile_row integer, tile_data blob);
  CREATE UNIQUE INDEX tile_index on tiles (zoom_level, tile_column, tile_row);
`);

const meta = {
  name: "Overture Buildings Kota Bogor (Optimized)",
  format: "pbf",
  minzoom: "14",
  maxzoom: "14",
  bounds: "106.725,-6.685,106.860,-6.500",
  center: "106.7900,-6.5950,14",
  type: "overlay",
  attribution: "© OpenStreetMap contributors © Overture Maps Foundation",
  json: JSON.stringify({
    vector_layers: [
      {
        id: "building",
        description: "Slimmed Overture Maps building footprints for Kota Bogor",
        minzoom: 14,
        maxzoom: 14,
        fields: { height: "Number" },
      },
    ],
  }),
};

const insertMeta = db.prepare("INSERT INTO metadata (name, value) VALUES (?, ?)");
for (const [k, v] of Object.entries(meta)) insertMeta.run(k, v);

const insertTile = db.prepare(
  "INSERT INTO tiles (zoom_level, tile_column, tile_row, tile_data) VALUES (?, ?, ?, ?)"
);

function lon2x(lon, z) {
  return Math.floor(((lon + 180) / 360) * (1 << z));
}
function lat2y(lat, z) {
  const rad = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * (1 << z));
}

const z = 14;
const xMin = lon2x(106.725, z);
const xMax = lon2x(106.860, z);
const yMin = lat2y(-6.500, z);
const yMax = lat2y(-6.685, z);

let count = 0;
let totalRawBefore = 0;
let totalRawAfter = 0;
let totalGzAfter = 0;
let maxTileGz = 0;

db.exec("BEGIN");
for (let x = xMin; x <= xMax; x++) {
  for (let y = yMin; y <= yMax; y++) {
    const res = await pm.getZxy(z, x, y);
    if (!res) continue;
    const raw = Buffer.from(res.data);
    totalRawBefore += raw.length;
    const slim = slimBuildingMvt(raw);
    totalRawAfter += slim.length;
    const gz = zlib.gzipSync(slim, { level: 9 });
    totalGzAfter += gz.length;
    if (gz.length > maxTileGz) maxTileGz = gz.length;
    const tmsY = (1 << z) - 1 - y;
    insertTile.run(z, x, tmsY, gz);
    count++;
  }
}
db.exec("COMMIT");
db.close();

console.log({
  tiles: count,
  rawBeforeMB: (totalRawBefore / 1048576).toFixed(2),
  rawAfterMB: (totalRawAfter / 1048576).toFixed(2),
  gzAfterMB: (totalGzAfter / 1048576).toFixed(2),
  maxTileGzKB: (maxTileGz / 1024).toFixed(1),
});
