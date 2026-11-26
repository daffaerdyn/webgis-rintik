import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";

const DATA_DIR = path.resolve(process.cwd(), "data");
const MAX_CHUNK_BYTES = 8 * 1024 * 1024; // Batas aman 8 MB per range request

function resolveTileFile(slug: string[]): string | null {
  if (!slug || slug.length !== 1) return null;
  const filename = slug[0];
  if (!filename || !filename.endsWith(".pmtiles") || filename.includes("..")) {
    return null;
  }
  const resolved = path.resolve(DATA_DIR, filename);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    return null;
  }
  return resolved;
}

function buildEtag(stat: fs.Stats): string {
  return `"${stat.size}-${Math.trunc(stat.mtimeMs)}"`;
}

export async function HEAD(
  _request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const filePath = resolveTileFile(slug);
  if (!filePath || !fs.existsSync(filePath)) {
    return new NextResponse(null, { status: 404 });
  }

  const stat = await fs.promises.stat(filePath);
  return new NextResponse(null, {
    status: 200,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(stat.size),
      "Content-Type": "application/vnd.pmtiles",
      "Cache-Control": "public, max-age=604800, immutable",
      ETag: buildEtag(stat),
    },
  });
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> }
) {
  const { slug } = await context.params;
  const filePath = resolveTileFile(slug);
  if (!filePath || !fs.existsSync(filePath)) {
    return NextResponse.json({ error: "Tile archive not found" }, { status: 404 });
  }

  const stat = await fs.promises.stat(filePath);
  const fileSize = stat.size;
  const etag = buildEtag(stat);
  const rangeHeader = request.headers.get("range");

  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    let start: number;
    let end: number;

    if (match[1] === "" && match[2] !== "") {
      // Suffix range: bytes=-500
      const suffix = parseInt(match[2], 10);
      start = Math.max(0, fileSize - suffix);
      end = fileSize - 1;
    } else if (match[1] !== "") {
      start = parseInt(match[1], 10);
      end = match[2] !== "" ? parseInt(match[2], 10) : Math.min(fileSize - 1, start + MAX_CHUNK_BYTES - 1);
    } else {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start >= fileSize || end < start) {
      return new NextResponse(null, {
        status: 416,
        headers: { "Content-Range": `bytes */${fileSize}` },
      });
    }

    end = Math.min(end, fileSize - 1, start + MAX_CHUNK_BYTES - 1);
    const chunkSize = end - start + 1;
    const buffer = Buffer.allocUnsafe(chunkSize);

    const handle = await fs.promises.open(filePath, "r");
    try {
      const { bytesRead } = await handle.read(buffer, 0, chunkSize, start);
      const body = bytesRead === chunkSize ? buffer : buffer.subarray(0, bytesRead);

      return new NextResponse(new Uint8Array(body), {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${start + body.length - 1}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(body.length),
          "Content-Type": "application/vnd.pmtiles",
          "Cache-Control": "public, max-age=604800, immutable",
          ETag: etag,
        },
      });
    } finally {
      await handle.close();
    }
  }

  // Fallback jika diakses tanpa header Range
  const fileStream = fs.createReadStream(filePath);
  const stream = new ReadableStream({
    start(controller) {
      fileStream.on("data", (chunk) => controller.enqueue(chunk));
      fileStream.on("end", () => controller.close());
      fileStream.on("error", (err) => controller.error(err));
    },
    cancel() {
      fileStream.destroy();
    },
  });

  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Accept-Ranges": "bytes",
      "Content-Length": String(fileSize),
      "Content-Type": "application/vnd.pmtiles",
      "Cache-Control": "public, max-age=604800, immutable",
      ETag: etag,
    },
  });
}
