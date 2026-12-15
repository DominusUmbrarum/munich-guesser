// Datenmodell der Pencil-Testseite: Striche als Punktdaten (für eine spätere Handschrifterkennung),
// Rückgängig/Wiederholen, Radierer-Treffer und das Speicherformat. Ohne DOM, damit es testbar bleibt.

/** Ein Punkt: x, y in CSS-Pixeln (links oben = 0,0), Druck 0–1, Zeit in ms seit Strichbeginn. */
export type Point = [x: number, y: number, pressure: number, t: number];

export type Stroke = {
  id: string;
  /** Zeitpunkt des ersten Punkts (ms seit 1970) */
  start: number;
  color: string;
  /** Strichstärke-Stufe in px (Durchmesser bei vollem Druck) */
  size: number;
  /** "pen" (echter Druck) oder "mouse" (simulierter Druck) */
  input: "pen" | "mouse";
  points: Point[];
};

export type Background = "blank" | "grid" | "lines";

export const COLORS = [
  { id: "black", label: "Schwarz", value: "#1C1C1E" },
  { id: "blue", label: "Blau", value: "#1F57D6" },
  { id: "red", label: "Rot", value: "#D2352A" },
] as const;

export const SIZES = [
  { id: "fine", label: "Fein", value: 3 },
  { id: "medium", label: "Mittel", value: 5 },
  { id: "thick", label: "Dick", value: 9 },
] as const;

export const BACKGROUNDS: { id: Background; label: string }[] = [
  { id: "blank", label: "Leer" },
  { id: "grid", label: "Kariert" },
  { id: "lines", label: "Liniert" },
];

const r = (v: number, d: number) => Math.round(v * d) / d;

/** Punkt kompakt runden: Position auf 0,01 px, Druck auf 0,001, Zeit auf 0,1 ms. */
export function makePoint(x: number, y: number, pressure: number, t: number): Point {
  return [r(x, 100), r(y, 100), r(Math.min(1, Math.max(0, pressure)), 1000), r(Math.max(0, t), 10)];
}

/* ---------------- Rückgängig / Wiederholen ---------------- */

export type Action =
  | { type: "add"; stroke: Stroke }
  | { type: "erase"; removed: { stroke: Stroke; index: number }[] }
  | { type: "clear"; strokes: Stroke[] };

export type Doc = { strokes: Stroke[]; undo: Action[]; redo: Action[] };

export const MAX_HISTORY = 200;

export const emptyDoc = (strokes: Stroke[] = []): Doc => ({ strokes, undo: [], redo: [] });

function apply(strokes: Stroke[], a: Action): Stroke[] {
  if (a.type === "add") return [...strokes, a.stroke];
  if (a.type === "clear") return [];
  const gone = new Set(a.removed.map((x) => x.stroke.id));
  return strokes.filter((s) => !gone.has(s.id));
}

function revert(strokes: Stroke[], a: Action): Stroke[] {
  if (a.type === "add") return strokes.filter((s) => s.id !== a.stroke.id);
  if (a.type === "clear") return [...a.strokes];
  const out = [...strokes];
  for (const { stroke, index } of [...a.removed].sort((x, y) => x.index - y.index)) out.splice(Math.min(index, out.length), 0, stroke);
  return out;
}

/** Neue Aktion ausführen (leert Wiederholen). Leere Aktionen ändern nichts. */
export function perform(doc: Doc, a: Action): Doc {
  if (a.type === "erase" && a.removed.length === 0) return doc;
  if (a.type === "clear" && doc.strokes.length === 0) return doc;
  return { strokes: apply(doc.strokes, a), undo: [...doc.undo, a].slice(-MAX_HISTORY), redo: [] };
}

export function undo(doc: Doc): Doc {
  const a = doc.undo[doc.undo.length - 1];
  if (!a) return doc;
  return { strokes: revert(doc.strokes, a), undo: doc.undo.slice(0, -1), redo: [...doc.redo, a] };
}

export function redo(doc: Doc): Doc {
  const a = doc.redo[doc.redo.length - 1];
  if (!a) return doc;
  return { strokes: apply(doc.strokes, a), undo: [...doc.undo, a], redo: doc.redo.slice(0, -1) };
}

/** Strich-Entfernen fürs Radieren: merkt sich die Position, damit Rückgängig die Reihenfolge wiederherstellt. */
export function eraseAction(strokes: Stroke[], ids: Set<string>): Action {
  const removed: { stroke: Stroke; index: number }[] = [];
  strokes.forEach((stroke, index) => ids.has(stroke.id) && removed.push({ stroke, index }));
  return { type: "erase", removed };
}

/* ---------------- Radierer: welcher Strich wird berührt? ---------------- */

export type Box = { minX: number; minY: number; maxX: number; maxY: number };

export function bounds(points: Point[]): Box {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

/** Abstand² vom Punkt p zur Strecke a–b. */
function distSqToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len = dx * dx + dy * dy;
  let t = len ? ((px - ax) * dx + (py - ay) * dy) / len : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + t * dx - px, cy = ay + t * dy - py;
  return cx * cx + cy * cy;
}

/** Schneiden sich die Strecken a–b und c–d? */
function segmentsCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const o = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = o(cx, cy, dx, dy, ax, ay), d2 = o(cx, cy, dx, dy, bx, by);
  const d3 = o(ax, ay, bx, by, cx, cy), d4 = o(ax, ay, bx, by, dx, dy);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

/**
 * Berührt die Radierer-Bewegung von (ax,ay) nach (bx,by) mit Radius `radius` den Strich?
 * Geprüft wird jede Strichstrecke gegen die Radierer-Strecke (Schnitt oder Abstand), plus die halbe Strichbreite.
 */
export function strokeHit(stroke: Stroke, box: Box, ax: number, ay: number, bx: number, by: number, radius: number): boolean {
  const reach = radius + stroke.size / 2;
  if (Math.max(ax, bx) < box.minX - reach || Math.min(ax, bx) > box.maxX + reach) return false;
  if (Math.max(ay, by) < box.minY - reach || Math.min(ay, by) > box.maxY + reach) return false;
  const r2 = reach * reach;
  const pts = stroke.points;
  if (pts.length === 1) return distSqToSegment(pts[0][0], pts[0][1], ax, ay, bx, by) <= r2;
  for (let i = 1; i < pts.length; i++) {
    const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
    // Abstand zweier Strecken = 0 bei Schnitt, sonst der kleinste Endpunkt-zu-Strecke-Abstand
    if (
      segmentsCross(ax, ay, bx, by, x1, y1, x2, y2) ||
      distSqToSegment(ax, ay, x1, y1, x2, y2) <= r2 ||
      distSqToSegment(bx, by, x1, y1, x2, y2) <= r2 ||
      distSqToSegment(x1, y1, ax, ay, bx, by) <= r2 ||
      distSqToSegment(x2, y2, ax, ay, bx, by) <= r2
    )
      return true;
  }
  return false;
}

/* ---------------- Speichern im Browser ---------------- */

export const STORAGE_KEY = "eship-pencil-test-v1";

export type Saved = {
  version: 1;
  savedAt: number;
  /** Größe der Schreibfläche beim Speichern (CSS-Pixel) und Pixeldichte */
  canvas: { width: number; height: number; dpr: number };
  background: Background;
  color: string;
  size: number;
  strokes: Stroke[];
};

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

function cleanStroke(v: unknown): Stroke | null {
  if (!v || typeof v !== "object") return null;
  const s = v as Record<string, unknown>;
  if (typeof s.id !== "string" || !isNum(s.start) || typeof s.color !== "string" || !isNum(s.size) || !Array.isArray(s.points)) return null;
  const points = s.points.filter((p): p is Point => Array.isArray(p) && p.length === 4 && p.every(isNum));
  if (!points.length) return null;
  return { id: s.id, start: s.start, color: s.color, size: s.size, input: s.input === "mouse" ? "mouse" : "pen", points };
}

/** Gespeicherten Stand lesen; Kaputtes wird verworfen statt die Seite abstürzen zu lassen. */
export function parseSaved(raw: string | null): Saved | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Record<string, unknown>;
    if (!v || v.version !== 1 || !Array.isArray(v.strokes)) return null;
    const bg = BACKGROUNDS.some((b) => b.id === v.background) ? (v.background as Background) : "blank";
    const color = COLORS.some((c) => c.value === v.color) ? (v.color as string) : COLORS[0].value;
    const size = SIZES.some((s) => s.value === v.size) ? (v.size as number) : SIZES[1].value;
    const c = (v.canvas ?? {}) as Record<string, unknown>;
    return {
      version: 1,
      savedAt: isNum(v.savedAt) ? v.savedAt : 0,
      canvas: { width: isNum(c.width) ? c.width : 0, height: isNum(c.height) ? c.height : 0, dpr: isNum(c.dpr) ? c.dpr : 1 },
      background: bg,
      color,
      size,
      strokes: v.strokes.map(cleanStroke).filter((s): s is Stroke => s !== null),
    };
  } catch {
    return null;
  }
}

/* ---------------- Hintergrund ---------------- */

export const GRID_STEP = 24; // Kästchen (etwa 5 mm auf dem iPad)
export const LINE_STEP = 40; // Zeilenabstand liniert
export const LINE_TOP = 96; // erste Linie unter der Werkzeugleiste
