"use client";

import type * as maplibregl from "maplibre-gl";
import {
  CATEGORY_COLORS,
  SCHOOL_CAP_BASE_PATH,
  SCHOOL_CAP_TOP_PATH,
  TEARDROP_SVG_PATH,
} from "./MapCustomPins";

const CATEGORIES = Object.keys(CATEGORY_COLORS);

function getCanvasImageData(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): ImageData | null {
  if (typeof document === "undefined") return null;
  const dpr = 2; // Retina crisp 2x
  const canvas = document.createElement("canvas");
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(dpr, dpr);
  draw(ctx);
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

function drawCategorySprite(color: string): ImageData | null {
  return getCanvasImageData(30, 38, (ctx) => {
    ctx.save();
    ctx.translate(2, 2);
    ctx.scale(26 / 28, 34 / 36);

    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = 3.5;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1.5;

    const path = new Path2D(TEARDROP_SVG_PATH);
    ctx.fillStyle = color;
    ctx.fill(path);

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.3;
    ctx.stroke(path);

    ctx.beginPath();
    ctx.arc(14, 14, 4.5, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();
    ctx.restore();
  });
}

function drawCompetitorSprite(color: string): ImageData | null {
  return getCanvasImageData(36, 44, (ctx) => {
    ctx.save();
    ctx.translate(4, 5);

    ctx.beginPath();
    ctx.arc(14, 13, 14.5, 0, Math.PI * 2);
    ctx.strokeStyle = "#C62828";
    ctx.lineWidth = 2;
    ctx.setLineDash([3.5, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1.5;

    const path = new Path2D(TEARDROP_SVG_PATH);
    ctx.fillStyle = color;
    ctx.fill(path);

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.beginPath();
    ctx.arc(14, 14, 5, 0, Math.PI * 2);
    ctx.fillStyle = "#FFFFFF";
    ctx.fill();

    ctx.beginPath();
    ctx.arc(14, 14, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = "#C62828";
    ctx.fill();
    ctx.restore();
  });
}

function drawSchoolSprite(): ImageData | null {
  return getCanvasImageData(30, 30, (ctx) => {
    ctx.save();
    ctx.translate(2, 2);

    ctx.shadowColor = "rgba(0, 0, 0, 0.25)";
    ctx.shadowBlur = 4;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 1.5;

    ctx.beginPath();
    ctx.arc(13, 13, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#059669";
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFFFF";
    ctx.stroke();

    ctx.translate(6, 6);
    ctx.scale(14 / 24, 14 / 24);
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D(SCHOOL_CAP_TOP_PATH));
    ctx.stroke(new Path2D(SCHOOL_CAP_BASE_PATH));
    ctx.restore();
  });
}

export function getUmkmSpriteId(
  variant: "category" | "competitor",
  category?: string | null
): string {
  const norm = (category || "").trim().toLowerCase();
  let canonical = "Fashion";
  if (norm.includes("kulin") || norm.includes("makan") || norm.includes("minum")) canonical = "Kuliner";
  else if (norm.includes("fash") || norm.includes("pakaian") || norm.includes("baju")) canonical = "Fashion";
  else if (norm.includes("jasa") || norm.includes("servis") || norm.includes("service")) canonical = "Jasa";
  else if (norm.includes("kera") || norm.includes("rajin") || norm.includes("kriya")) canonical = "Kerajinan";
  else if (norm.includes("tekno") || norm.includes("digital") || norm.includes("it")) canonical = "Teknologi";
  else {
    for (const key of CATEGORIES) {
      if (key.toLowerCase() === norm) {
        canonical = key;
        break;
      }
    }
  }
  return `rintik-pin-${variant}-${canonical}`;
}

export const SCHOOL_SPRITE_ID = "rintik-pin-school";

/**
 * Daftarkan seluruh sprite SVG ke GPU MapLibre (sekali per style load)
 * agar ribuan pin dirender mulus 60fps tanpa DOM overhead.
 */
export function registerMapLibrePinSprites(map: maplibregl.Map): void {
  for (const cat of CATEGORIES) {
    const color = CATEGORY_COLORS[cat];
    const catId = `rintik-pin-category-${cat}`;
    if (!map.hasImage(catId)) {
      const img = drawCategorySprite(color);
      if (img) map.addImage(catId, img, { pixelRatio: 2 });
    }

    const compId = `rintik-pin-competitor-${cat}`;
    if (!map.hasImage(compId)) {
      const img = drawCompetitorSprite(color);
      if (img) map.addImage(compId, img, { pixelRatio: 2 });
    }
  }

  if (!map.hasImage(SCHOOL_SPRITE_ID)) {
    const schoolImg = drawSchoolSprite();
    if (schoolImg) map.addImage(SCHOOL_SPRITE_ID, schoolImg, { pixelRatio: 2 });
  }
}
