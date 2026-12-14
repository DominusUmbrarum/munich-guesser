/**
 * Markierungen (Flags) für Karteikarten und Prüfungsfragen.
 * Jede Markierung hat eine Kategorie (warum markiert) und eine Farbe (frei wählbar, jede Kategorie bringt eine eigene mit).
 * Schlüssel: `c:<Karten-ID>` für Karten, `q:<Fragen-ID>` für Prüfungsfragen.
 */
export type FlagColor = "red" | "orange" | "yellow" | "green" | "blue" | "violet" | "grey";
export type FlagCat = "review" | "unclear" | "important" | "error" | "ask";
export type FlagRef = `c:${string}` | `q:${string}`;

/** Gespeicherter Stand; `cleared` bleibt erhalten, damit das Entfernen auf andere Geräte synchronisiert. */
export type Flag = { cat: FlagCat; color: FlagColor; updated: number; cleared?: boolean };

export const FLAG_COLORS: { key: FlagColor; name: string; hex: string }[] = [
  { key: "red", name: "Rot", hex: "#FF4D5E" },
  { key: "orange", name: "Orange", hex: "#FF9A3C" },
  { key: "yellow", name: "Gelb", hex: "#F5D33F" },
  { key: "green", name: "Grün", hex: "#4FD18B" },
  { key: "blue", name: "Blau", hex: "#4D9DFF" },
  { key: "violet", name: "Lila", hex: "#A98BFF" },
  { key: "grey", name: "Grau", hex: "#9A9AA6" },
];
export const FLAG_HEX = Object.fromEntries(FLAG_COLORS.map((c) => [c.key, c.hex])) as Record<FlagColor, string>;

export const FLAG_CATS: { key: FlagCat; label: string; hint: string; color: FlagColor }[] = [
  { key: "review", label: "Nochmal ansehen", hint: "Will ich mir gezielt wiederholen", color: "orange" },
  { key: "unclear", label: "Nicht verstanden", hint: "Inhalt ist mir noch unklar", color: "red" },
  { key: "important", label: "Wichtig", hint: "Unbedingt für die Klausur merken", color: "yellow" },
  { key: "ask", label: "Später fragen", hint: "Im Tutorium oder in der Lerngruppe klären", color: "blue" },
  { key: "error", label: "Fehler gefunden", hint: "Karte oder Frage stimmt so nicht", color: "violet" },
];
export const FLAG_CAT = Object.fromEntries(FLAG_CATS.map((c) => [c.key, c])) as Record<FlagCat, (typeof FLAG_CATS)[number]>;

const isCat = (v: unknown): v is FlagCat => typeof v === "string" && v in FLAG_CAT;
const isColor = (v: unknown): v is FlagColor => typeof v === "string" && v in FLAG_HEX;

/** Aktive Markierung oder null (entfernt, unbekannt, kaputt). */
export function activeFlag(f: Flag | null | undefined): Flag | null {
  if (!f || f.cleared || !isCat(f.cat) || !isColor(f.color)) return null;
  return f;
}

/**
 * Neue Markierung nach einer Auswahl im Menü.
 * - Kategorie gewählt: Farbe bleibt, wenn sie bewusst geändert wurde, sonst kommt die Farbe der Kategorie.
 * - Farbe gewählt: Kategorie bleibt, ohne bisherige Markierung „Nochmal ansehen“.
 */
export function pickFlag(prev: Flag | null | undefined, pick: { cat?: FlagCat; color?: FlagColor }, now: number): Flag {
  const cur = activeFlag(prev);
  if (pick.cat) {
    const custom = cur && cur.color !== FLAG_CAT[cur.cat].color;
    return { cat: pick.cat, color: pick.color ?? (custom ? cur.color : FLAG_CAT[pick.cat].color), updated: now };
  }
  return { cat: cur?.cat ?? "review", color: pick.color ?? cur?.color ?? "orange", updated: now };
}

export function clearFlag(prev: Flag | null | undefined, now: number): Flag {
  return { cat: prev?.cat ?? "review", color: prev?.color ?? "orange", updated: now, cleared: true };
}

export type FlagGroup = { cat: FlagCat; color: FlagColor; ids: string[] };

/**
 * Markierte Einträge einer Art (Karten `c` oder Fragen `q`), gruppiert nach Kategorie und Farbe.
 * Reihenfolge wie im Menü, innerhalb einer Kategorie nach Farbe. `skip`: Einträge, die nicht zählen (z. B. gelöschte Karten).
 */
export function flagGroups(flags: Record<string, Flag>, kind: "c" | "q", skip?: (id: string) => boolean): FlagGroup[] {
  const map = new Map<string, FlagGroup>();
  for (const [ref, raw] of Object.entries(flags)) {
    if (!ref.startsWith(kind + ":")) continue;
    const f = activeFlag(raw);
    if (!f) continue;
    const id = ref.slice(2);
    if (skip?.(id)) continue;
    const k = `${f.cat}|${f.color}`;
    const g = map.get(k) ?? { cat: f.cat, color: f.color, ids: [] };
    g.ids.push(id);
    map.set(k, g);
  }
  const catIdx = (c: FlagCat) => FLAG_CATS.findIndex((x) => x.key === c);
  const colIdx = (c: FlagColor) => FLAG_COLORS.findIndex((x) => x.key === c);
  return [...map.values()].sort((a, b) => catIdx(a.cat) - catIdx(b.cat) || colIdx(a.color) - colIdx(b.color));
}
