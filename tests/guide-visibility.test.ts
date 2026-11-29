import test from "node:test";
import assert from "node:assert/strict";

import {
  GUIDE_STORAGE_KEYS,
  HARD_RELOAD_COOKIE,
  consumeHardReloadReset,
  markGuideSeen,
  markPendingHardReload,
  resetGuideRuntimeForTests,
  shouldAutoOpenGuide,
  type GuideStorageAdapter,
  type HardReloadEnv,
} from "../src/lib/guideVisibility.ts";

function createMemoryStorage(): GuideStorageAdapter {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

test("guideVisibility — first visit, Back navigation, normal refresh, and Ctrl+Shift+R reset", async (t) => {
  await t.test("shows guide on first visit to each map, suppresses on Back+reopen and normal refresh", () => {
    resetGuideRuntimeForTests();
    const session = createMemoryStorage();
    const local = createMemoryStorage();
    const env: HardReloadEnv = {
      sessionStorage: session,
      localStorage: local,
      getCookie: () => "",
      clearCookie: () => {},
    };

    // 1. Pertama buka web -> loader & Map Pengunjung muncul
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.loader, env), true);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), true);

    // 2. Loader selesai & tutup modal -> Back ke landing page -> buka Map Pengunjung lagi -> tidak muncul
    markGuideSeen(GUIDE_STORAGE_KEYS.loader, env);
    markGuideSeen(GUIDE_STORAGE_KEYS.pengunjung, env);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.loader, env), false);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), false);

    // 3. Refresh biasa (F5 / Ctrl+R -> tidak ada cookie hard reload) -> tetap tidak muncul
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), false);

    // 4. Buka Map Calon Usaha untuk pertama kali -> tetap muncul untuk peta kedua
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.calonUsaha, env), true);

    // 5. Tutup modal -> Back -> buka Map Calon Usaha lagi -> tidak muncul
    markGuideSeen(GUIDE_STORAGE_KEYS.calonUsaha, env);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.calonUsaha, env), false);
  });

  await t.test("Ctrl+Shift+R (HTTP no-cache cookie) resets guide visibility for both maps", () => {
    resetGuideRuntimeForTests();
    const session = createMemoryStorage();
    const local = createMemoryStorage();
    let cookie = "";

    const env: HardReloadEnv = {
      sessionStorage: session,
      localStorage: local,
      getCookie: () => cookie,
      clearCookie: (name) => {
        if (cookie.includes(`${name}=1`)) cookie = "";
      },
    };

    // User sudah melihat loader & kedua peta
    markGuideSeen(GUIDE_STORAGE_KEYS.loader, env);
    markGuideSeen(GUIDE_STORAGE_KEYS.pengunjung, env);
    markGuideSeen(GUIDE_STORAGE_KEYS.calonUsaha, env);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.loader, env), false);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), false);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.calonUsaha, env), false);

    // User menekan Ctrl+Shift+R (proxy Next.js menyetel cookie hard reload)
    cookie = `${HARD_RELOAD_COOKIE}=1`;
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.loader, env), true);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), true);
    assert.equal(cookie, "", "Cookie hard reload harus langsung dibersihkan setelah dikonsumsi");

    // Peta kedua juga ter-reset sehingga muncul sekali saat dibuka berikutnya
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.calonUsaha, env), true);

    // Refresh biasa berikutnya tidak memunculkan modal lagi
    markGuideSeen(GUIDE_STORAGE_KEYS.pengunjung, env);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), false);
  });

  await t.test("Ctrl+Shift+R client keyboard fallback resets within TTL and ignores stale flags", () => {
    resetGuideRuntimeForTests();
    const session = createMemoryStorage();
    let currentTime = 1_000;

    const env: HardReloadEnv = {
      sessionStorage: session,
      getCookie: () => "",
      clearCookie: () => {},
      now: () => currentTime,
    };

    markGuideSeen(GUIDE_STORAGE_KEYS.pengunjung, env);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), false);

    // Shortcut ditekan -> reload terjadi 500ms kemudian -> reset aktif
    markPendingHardReload(env);
    currentTime += 500;
    assert.equal(consumeHardReloadReset(env), true);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), true);

    // Flag basi (> 10 detik) tidak dianggap hard reload
    markGuideSeen(GUIDE_STORAGE_KEYS.pengunjung, env);
    markPendingHardReload(env);
    currentTime += 20_000;
    assert.equal(consumeHardReloadReset(env), false);
    assert.equal(shouldAutoOpenGuide(GUIDE_STORAGE_KEYS.pengunjung, env), false);
  });
});
