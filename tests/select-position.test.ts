import test from "node:test";
import assert from "node:assert/strict";

import { computeSelectMenuCoords } from "../src/lib/selectPosition.ts";

test("computeSelectMenuCoords — keeps dropdown container strictly inside viewport", async (t) => {
  await t.test("Wilayah administrasi opening downward on 1279x549 laptop viewport never clips bottom", () => {
    const viewportHeight = 549;
    const coords = computeSelectMenuCoords({
      rect: { left: 320, top: 248, bottom: 282, width: 183 },
      viewportWidth: 1279,
      viewportHeight,
      minMenuWidth: 250,
    });

    assert.ok(coords.top !== undefined, "Should open downward when spaceBelow > spaceAbove");
    assert.equal(coords.top, 288);
    assert.equal(coords.bottom, undefined);
    assert.equal(coords.width, 250);
    assert.ok(
      coords.top + coords.maxHeight <= viewportHeight - 12,
      `Menu bottom (${coords.top + coords.maxHeight}) must stay <= viewportH - 12 (${viewportHeight - 12})`
    );
  });

  await t.test("Rentang Harga opening upward on 1279x549 laptop viewport never clips top header", () => {
    const viewportHeight = 549;
    const coords = computeSelectMenuCoords({
      rect: { left: 320, top: 326, bottom: 360, width: 183 },
      viewportWidth: 1279,
      viewportHeight,
      minMenuWidth: 315,
    });

    assert.ok(coords.bottom !== undefined, "Should flip upward when spaceBelow < preferredHeight and spaceAbove > spaceBelow");
    assert.equal(coords.top, undefined);
    assert.equal(coords.bottom, 549 - 326 + 6);
    assert.equal(coords.width, 315);

    const minTopY = viewportHeight - coords.bottom - coords.maxHeight;
    assert.ok(
      minTopY >= 12,
      `Menu top (${minTopY}) must stay >= 12px from top edge of viewport`
    );
  });

  await t.test("Caps total height cleanly on tall desktop viewports (1920x960)", () => {
    const coords = computeSelectMenuCoords({
      rect: { left: 320, top: 248, bottom: 282, width: 183 },
      viewportWidth: 1920,
      viewportHeight: 960,
      minMenuWidth: 250,
    });

    assert.equal(coords.top, 288);
    assert.equal(coords.maxHeight, 420);
  });

  await t.test("Clamps menu width and horizontal position on narrow mobile viewports", () => {
    const mobile360 = computeSelectMenuCoords({
      rect: { left: 190, top: 480, bottom: 514, width: 150 },
      viewportWidth: 360,
      viewportHeight: 640,
      minMenuWidth: 315,
    });
    assert.equal(mobile360.width, 315);
    assert.equal(mobile360.left, 33);
    assert.ok(mobile360.bottom !== undefined);
    assert.ok(640 - mobile360.bottom - mobile360.maxHeight >= 12);

    const mobile320 = computeSelectMenuCoords({
      rect: { left: 160, top: 480, bottom: 514, width: 140 },
      viewportWidth: 320,
      viewportHeight: 640,
      minMenuWidth: 315,
    });
    assert.equal(mobile320.width, 296);
    assert.equal(mobile320.left, 12);
    assert.ok(mobile320.bottom !== undefined);
    assert.ok(640 - mobile320.bottom - mobile320.maxHeight >= 12);
  });

  await t.test("Never forces min height past available space on ultra-short viewports (320px height)", () => {
    const viewportHeight = 320;
    const coordsDown = computeSelectMenuCoords({
      rect: { left: 20, top: 60, bottom: 94, width: 160 },
      viewportWidth: 800,
      viewportHeight,
      minMenuWidth: 250,
    });
    assert.ok(coordsDown.top !== undefined);
    assert.ok(coordsDown.top + coordsDown.maxHeight <= viewportHeight - 12);

    const coordsUp = computeSelectMenuCoords({
      rect: { left: 20, top: 220, bottom: 254, width: 160 },
      viewportWidth: 800,
      viewportHeight,
      minMenuWidth: 250,
    });
    assert.ok(coordsUp.bottom !== undefined);
    assert.ok(viewportHeight - coordsUp.bottom - coordsUp.maxHeight >= 12);
  });
});
