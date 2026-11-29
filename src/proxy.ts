import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { HARD_RELOAD_COOKIE } from "./lib/guideVisibility";

/**
 * Proxy Next.js 16 untuk mendeteksi hard reload (Ctrl+Shift+R / Cmd+Shift+R)
 * melalui header cache-control/pragma `no-cache` pada permintaan dokumen HTML utama,
 * tanpa memengaruhi refresh biasa (F5 / Ctrl+R) maupun navigasi antar-halaman.
 */
export function proxy(request: NextRequest) {
  const response = NextResponse.next();

  const isRscOrPrefetch =
    request.headers.has("rsc") ||
    request.headers.has("next-router-prefetch") ||
    request.headers.get("purpose") === "prefetch";
  const secFetchDest = request.headers.get("sec-fetch-dest");
  const isDocument = !secFetchDest || secFetchDest === "document";

  if (!isRscOrPrefetch && isDocument) {
    const cacheControl = (request.headers.get("cache-control") ?? "").toLowerCase();
    const pragma = (request.headers.get("pragma") ?? "").toLowerCase();
    const isHardReload =
      cacheControl.includes("no-cache") || pragma.includes("no-cache");

    if (isHardReload) {
      response.cookies.set(HARD_RELOAD_COOKIE, "1", {
        path: "/",
        maxAge: 15,
        sameSite: "lax",
        httpOnly: false,
      });
    }
  }

  return response;
}

export const config = {
  matcher: ["/", "/map/pengunjung", "/map/calon-usaha"],
};
