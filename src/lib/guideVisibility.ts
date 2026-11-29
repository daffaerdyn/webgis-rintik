export const GUIDE_STORAGE_KEYS = {
  loader: "rintik_loader_seen_v1",
  pengunjung: "rintik_guide_seen_pengunjung_v2",
  calonUsaha: "rintik_guide_seen_calon_usaha_v2",
} as const;

const LEGACY_LOCAL_KEYS = [
  "rintik_guide_seen_pengunjung_v1",
  "rintik_guide_seen_calon_usaha_v1",
] as const;

export const HARD_RELOAD_COOKIE = "rintik_hard_reload";
export const HARD_RELOAD_PENDING_KEY = "rintik_pending_hard_reload";
const PENDING_HARD_RELOAD_TTL_MS = 10_000;

export interface GuideStorageAdapter {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface HardReloadEnv {
  sessionStorage?: GuideStorageAdapter | null;
  localStorage?: GuideStorageAdapter | null;
  getCookie?: () => string;
  clearCookie?: (name: string) => void;
  now?: () => number;
}

let hardReloadConsumedInPage = false;

/** Reset guard internal khusus untuk kebutuhan unit test. */
export function resetGuideRuntimeForTests(): void {
  hardReloadConsumedInPage = false;
}

function getBrowserEnv(): HardReloadEnv {
  if (typeof window === "undefined") return {};
  return {
    sessionStorage: (() => {
      try {
        return window.sessionStorage;
      } catch {
        return null;
      }
    })(),
    localStorage: (() => {
      try {
        return window.localStorage;
      } catch {
        return null;
      }
    })(),
    getCookie: () => (typeof document !== "undefined" ? document.cookie : ""),
    clearCookie: (name: string) => {
      if (typeof document !== "undefined") {
        document.cookie = `${name}=; path=/; max-age=0; SameSite=Lax`;
      }
    },
    now: () => Date.now(),
  };
}

function hasCookieFlag(cookieString: string, name: string): boolean {
  if (!cookieString) return false;
  return cookieString
    .split(";")
    .some((part) => part.trim().startsWith(`${name}=1`));
}

/**
 * Menandai bahwa pengguna baru saja menekan shortcut hard reload (Ctrl+Shift+R / Cmd+Shift+R).
 */
export function markPendingHardReload(env?: HardReloadEnv): void {
  const resolved = env ?? getBrowserEnv();
  const storage = resolved.sessionStorage;
  if (!storage) return;
  try {
    const ts = (resolved.now ?? Date.now)();
    storage.setItem(HARD_RELOAD_PENDING_KEY, String(ts));
  } catch {
    // Abaikan error kuota/private mode
  }
}

/**
 * Mengonsumsi sinyal hard reload (cookie dari proxy Next.js saat Ctrl+Shift+R atau flag keyboard)
 * sekali per pemuatan dokumen penuh. Bila terdeteksi hard reload, status "sudah lihat panduan"
 * untuk kedua peta dihapus agar modal panduan tampil ulang secara default.
 */
export function consumeHardReloadReset(env?: HardReloadEnv): boolean {
  if (!env && hardReloadConsumedInPage) {
    return false;
  }

  const resolved = env ?? getBrowserEnv();
  const session = resolved.sessionStorage;
  const local = resolved.localStorage;
  const now = (resolved.now ?? Date.now)();

  // Bersihkan kunci localStorage versi lama agar tidak mengganggu perilaku sesi saat ini
  if (local) {
    try {
      for (const oldKey of LEGACY_LOCAL_KEYS) {
        local.removeItem(oldKey);
      }
    } catch {
      // noop
    }
  }

  const cookieStr = resolved.getCookie ? resolved.getCookie() : "";
  const hasServerCookie = hasCookieFlag(cookieStr, HARD_RELOAD_COOKIE);

  let hasValidPendingFlag = false;
  if (session) {
    try {
      const rawPending = session.getItem(HARD_RELOAD_PENDING_KEY);
      if (rawPending) {
        session.removeItem(HARD_RELOAD_PENDING_KEY);
        const ts = Number(rawPending);
        if (Number.isFinite(ts) && now - ts >= 0 && now - ts <= PENDING_HARD_RELOAD_TTL_MS) {
          hasValidPendingFlag = true;
        }
      }
    } catch {
      // noop
    }
  }

  if (hasServerCookie && resolved.clearCookie) {
    resolved.clearCookie(HARD_RELOAD_COOKIE);
  }

  if (!env) {
    hardReloadConsumedInPage = true;
  }

  const isHardReload = hasServerCookie || hasValidPendingFlag;
  if (isHardReload && session) {
    try {
      session.removeItem(GUIDE_STORAGE_KEYS.loader);
      session.removeItem(GUIDE_STORAGE_KEYS.pengunjung);
      session.removeItem(GUIDE_STORAGE_KEYS.calonUsaha);
    } catch {
      // noop
    }
  }

  return isHardReload;
}

/**
 * Menentukan apakah modal panduan harus otomatis muncul saat membuka peta:
 * - Muncul default saat pertama kali membuka peta dalam sesi web ini
 * - Muncul ulang setelah hard reload (Ctrl+Shift+R)
 * - TIDAK muncul lagi saat Back + buka ulang peta, maupun saat refresh biasa (F5 / Ctrl+R).
 */
export function shouldAutoOpenGuide(
  storageKey: string,
  env?: HardReloadEnv
): boolean {
  const resolved = env ?? getBrowserEnv();
  consumeHardReloadReset(env);

  const session = resolved.sessionStorage;
  if (!session) return false;
  try {
    return session.getItem(storageKey) !== "1";
  } catch {
    return false;
  }
}

/**
 * Mencatat bahwa modal panduan untuk peta tertentu sudah ditampilkan/ditutup pada sesi ini.
 */
export function markGuideSeen(storageKey: string, env?: HardReloadEnv): void {
  const resolved = env ?? getBrowserEnv();
  const session = resolved.sessionStorage;
  if (!session) return;
  try {
    session.setItem(storageKey, "1");
  } catch {
    // Abaikan error penyimpanan (mis. private browsing)
  }
}
