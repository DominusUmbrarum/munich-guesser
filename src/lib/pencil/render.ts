"use client";
import { getStroke, type StrokeOptions } from "perfect-freehand";
import { GRID_STEP, LINE_STEP, LINE_TOP, type Background, type Stroke } from "./model";

export const PAPER = "#FBFAF7";

/** perfect-freehand: Stift mit echtem Druck, Maus mit simuliertem (schneller = dünner). Wenig streamline = wenig Nachziehen. */
export function strokeOptions(s: Pick<Stroke, "size" | "input">, last: boolean): StrokeOptions {
  return {
    size: s.size,
    thinning: s.input === "pen" ? 0.65 : 0.5,
    smoothing: 0.55,
    streamline: 0.32,
    simulatePressure: s.input !== "pen",
    easing: (t) => t,
    start: { taper: false, cap: true },
    end: { taper: false, cap: true },
    last,
  };
}

/** Umriss-Polygon von perfect-freehand als Path2D (geglättet mit quadratischen Kurven). */
export function outlinePath(outline: number[][]): Path2D {
  const path = new Path2D();
  const n = outline.length;
  if (n < 2) return path;
  path.moveTo(outline[0][0], outline[0][1]);
  for (let i = 0; i < n; i++) {
    const [x0, y0] = outline[i];
    const [x1, y1] = outline[(i + 1) % n];
    path.quadraticCurveTo(x0, y0, (x0 + x1) / 2, (y0 + y1) / 2);
  }
  path.closePath();
  return path;
}

export function pathFor(points: number[][], s: Pick<Stroke, "size" | "input">, last: boolean): Path2D {
  return outlinePath(getStroke(points, strokeOptions(s, last)));
}

/** Papier mit Kästchen oder Linien. w/h in CSS-Pixeln, der Kontext ist schon auf die Pixeldichte skaliert. */
export function drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number, bg: Background): void {
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, w, h);
  if (bg === "blank") return;
  ctx.save();
  ctx.lineWidth = 1;
  if (bg === "grid") {
    ctx.strokeStyle = "rgba(60, 90, 140, 0.16)";
    ctx.beginPath();
    for (let x = GRID_STEP; x < w; x += GRID_STEP) {
      ctx.moveTo(Math.round(x) + 0.5, 0);
      ctx.lineTo(Math.round(x) + 0.5, h);
    }
    for (let y = GRID_STEP; y < h; y += GRID_STEP) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(w, Math.round(y) + 0.5);
    }
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(60, 90, 140, 0.22)";
    ctx.beginPath();
    for (let y = LINE_TOP; y < h; y += LINE_STEP) {
      ctx.moveTo(0, Math.round(y) + 0.5);
      ctx.lineTo(w, Math.round(y) + 0.5);
    }
    ctx.stroke();
    // Randlinie wie im Schulheft
    ctx.strokeStyle = "rgba(210, 53, 42, 0.28)";
    ctx.beginPath();
    ctx.moveTo(72.5, 0);
    ctx.lineTo(72.5, h);
    ctx.stroke();
  }
  ctx.restore();
}
