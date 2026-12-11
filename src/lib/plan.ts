import data from "./cards.json";
import { DEFAULT_EXAM_DAY, parseDay, setExamDay } from "./srs";

export type Deck = { id: string; week: number; guest: boolean; title: string };
export type Card = { id: string; deck: string; front: string; back: string; exam: string; topic: string };

export const DECKS = data.decks as Deck[];
export const CARDS = data.cards as Card[]; // in Lernreihenfolge: Vorlesung, dann Gastvortrag, Woche für Woche
export const CARD_INDEX = new Map(CARDS.map((c, i) => [c.id, i]));

export function deckLabel(d: Deck): string {
  return d.guest ? `Woche ${d.week} · Gast: ${d.title}` : `Woche ${d.week} · ${d.title}`;
}
export const DECK_BY_ID = new Map(DECKS.map((d) => [d.id, d]));

/** Gedämpfte Lichtfarben, links nach rechts verlaufend (wie die Vorlage: Flieder, Rosa, Bernstein, Grün, Türkis). */
const RAINBOWS: string[][] = [
  ["#B58BFF", "#FF7BB0", "#FFC247", "#6FD66B", "#35C9C0"], // Flieder bis Türkis
  ["#8F6BFF", "#E86AC9", "#FF5E6C", "#FF9A4D", "#FFD166"], // Glut
  ["#FFB347", "#FF6F61", "#D45BB8", "#7A5CFF", "#3E8BFF"], // Abendrot
  ["#5CE1A8", "#2FB8D8", "#5B7CFF", "#B07CFF", "#FF8AC6"], // Polarlicht
  ["#D6F25B", "#5FD38D", "#2CC5C9", "#4F8BFF", "#9B7BFF"], // Frühling
];
/** Ein Farbton von tiefem Dunkel nach oben auslaufend: [Kern, Glanz]. */
const MONOS: [string, string][] = [
  ["#2F5BFF", "#9DB8FF"], // Kobalt
  ["#8250FF", "#C9B0FF"], // Violett
  ["#14C58A", "#9AF0CF"], // Smaragd
  ["#E43E9D", "#FFA8D6"], // Magenta
  ["#FF9A2E", "#FFD9A0"], // Bernstein
  ["#1BB6D3", "#A2EBFA"], // Türkis
];
type AuraSpec = { kind: "rainbow" | "mono"; pal: number; u: number; top?: boolean; mirror?: boolean };
/** Stil, Palette, Lage des Hügels (0 bis 100 von links) und Spiegelung je Stapel: gleiche Bildsprache, nicht überall gleich ausgerichtet. */
const DECK_AURA: AuraSpec[] = [
  { kind: "rainbow", pal: 0, u: 64 }, // W1
  { kind: "mono", pal: 1, u: 40 }, // W1 Gast
  { kind: "rainbow", pal: 2, u: 36, mirror: true }, // W2
  { kind: "mono", pal: 4, u: 60 }, // W2 Gast
  { kind: "rainbow", pal: 4, u: 70 }, // W3
  { kind: "mono", pal: 2, u: 45, top: true }, // W3 Gast
  { kind: "mono", pal: 0, u: 50 }, // W4
  { kind: "rainbow", pal: 3, u: 30, top: true }, // W4 Gast
  { kind: "rainbow", pal: 1, u: 56 }, // W5
  { kind: "mono", pal: 3, u: 62 }, // W5 Gast
  { kind: "rainbow", pal: 0, u: 36, mirror: true }, // W6
  { kind: "mono", pal: 5, u: 46 }, // W6 Gast
  { kind: "rainbow", pal: 4, u: 28, mirror: true, top: true }, // W7
];

/** Hauptfarbe und leiser Gegenton je Stapel für die Karteikarten im Aura-Stil und den Seitenhintergrund beim Lernen. */
const DECK_TONES: Record<string, [string, string]> = {
  w1: ["#FFC247", "#B58BFF"],
  w1g: ["#8250FF", "#C9B0FF"],
  w2: ["#D45BB8", "#FFB347"],
  w2g: ["#FF9A2E", "#FFD9A0"],
  w3: ["#5FD38D", "#D6F25B"],
  w3g: ["#14C58A", "#9AF0CF"],
  w4: ["#2F5BFF", "#9DB8FF"],
  w4g: ["#2FB8D8", "#B07CFF"],
  w5: ["#FF5E6C", "#FF9A4D"],
  w5g: ["#E43E9D", "#FFA8D6"],
  w6: ["#FFC247", "#35C9C0"],
  w6g: ["#1BB6D3", "#A2EBFA"],
  w7: ["#6FD66B", "#35C9C0"],
};
export function deckTones(id: string): [string, string] {
  return DECK_TONES[id] ?? ["#B9B6AE", "#8E8E96"];
}

/** Hauptfarbe eines Stapels (für Punkte und Akzente). */
export function deckColor(id: string): string {
  const i = DECKS.findIndex((d) => d.id === id);
  const sp = DECK_AURA[(i < 0 ? 0 : i) % DECK_AURA.length];
  return sp.kind === "rainbow" ? RAINBOWS[sp.pal][2] : MONOS[sp.pal][0];
}

/**
 * Licht-Verlauf nach der Vorlage, als SVG: sehr dunkler Grund, ein weicher halbtransparenter Hügel, dessen Kante vom Licht
 * umflossen wird, große stark verwischte Farbflächen dahinter, dunkle Ecken und leichtes Korn.
 * `rainbow` läuft durch fünf gedämpfte Farben, `mono` ist ein Farbton, der nach oben ausläuft, mit feinem Horizont-Glanz.
 * Wird als `background-image` mit `background-size: 100% 100%` gesetzt. `k` skaliert die Stärke, `small` verringert den Blur für Chips.
 */
export function deckAura(id: string, k = 1, small = false): string {
  const i = DECKS.findIndex((d) => d.id === id);
  const sp = DECK_AURA[(i < 0 ? 0 : i) % DECK_AURA.length];
  const o = (x: number) => Math.max(0, Math.min(1, x * k)).toFixed(2);
  const cx = Math.round(70 + (sp.u / 100) * 260); // Lage des Hügels entlang des Horizonts
  const bl = small ? 0.55 : 1; // Blur-Faktor
  const rainbow = sp.kind === "rainbow";
  const y0 = rainbow ? 336 : 366; // Höhe der Hügelkante
  const hh = rainbow ? 46 : 10; // Höhe des Hügels
  // Hügelkante: Welle mit Delle rechts vom Gipfel (Rainbow) oder flache Kuppe (Mono)
  const crest = rainbow
    ? `M-40 ${y0 + 28} C ${cx - 130} ${y0 + 26} ${cx - 90} ${y0 - hh} ${cx} ${y0 - hh} C ${cx + 55} ${y0 - hh} ${cx + 70} ${y0 + 14} ${cx + 125} ${y0 + 12} C ${cx + 190} ${y0 + 10} ${cx + 205} ${y0 - 14} 460 ${y0 - 4}`
    : `M-40 ${y0 + 12} C ${cx - 150} ${y0 + 10} ${cx - 120} ${y0 - hh} ${cx} ${y0 - hh} C ${cx + 120} ${y0 - hh} ${cx + 150} ${y0 + 10} 460 ${y0 + 12}`;
  const hill = `${crest} L 460 460 L -40 460 Z`;
  const pal = rainbow ? RAINBOWS[sp.pal] : [];
  const [m0, m1] = rainbow ? ["", ""] : MONOS[sp.pal];
  const blobs = rainbow
    ? pal.map((c, n) => `<ellipse cx="${30 + n * 85}" cy="${y0 - (n === 2 ? 4 : 14)}" rx="${n === 2 ? 110 : 92}" ry="${n === 2 ? 80 : 70}" fill="${c}" opacity="${o(n === 2 ? 0.95 : 0.8)}"/>`).join("") +
      `<ellipse cx="${cx}" cy="${y0 - 20}" rx="150" ry="95" fill="${pal[1]}" opacity="${o(0.28)}"/>`
    : `<ellipse cx="200" cy="${y0 + 70}" rx="300" ry="160" fill="${m0}" opacity="${o(1)}"/>` + `<ellipse cx="${cx}" cy="${y0 + 30}" rx="200" ry="55" fill="${m1}" opacity="${o(0.3)}"/>`;
  const rimStops = rainbow
    ? pal.map((c, n) => `<stop offset="${n / 4}" stop-color="${c}"/>`).join("")
    : `<stop offset="0" stop-color="${m0}"/><stop offset=".5" stop-color="${m1}"/><stop offset="1" stop-color="${m0}"/>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="${sp.top ? "xMidYMin" : "xMidYMax"} slice">` +
    `<defs>` +
    `<linearGradient id="r" gradientUnits="userSpaceOnUse" x1="-40" y1="0" x2="440" y2="0">${rimStops}</linearGradient>` +
    `<linearGradient id="h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3A3648" stop-opacity=".9"/><stop offset=".6" stop-color="#16151E" stop-opacity=".92"/></linearGradient>` +
    `<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset=".25" stop-color="${rainbow ? pal[1] : m0}" stop-opacity="0"/><stop offset="1" stop-color="${rainbow ? pal[1] : m0}" stop-opacity="${o(rainbow ? 0.12 : 0.22)}"/></linearGradient>` +
    `<radialGradient id="v" cx="50%" cy="62%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".7"/></radialGradient>` +
    `<filter id="b1" filterUnits="userSpaceOnUse" x="-400" y="-400" width="1200" height="1200"><feGaussianBlur stdDeviation="${Math.round(52 * bl)}"/></filter>` +
    `<filter id="b2" filterUnits="userSpaceOnUse" x="-400" y="-400" width="1200" height="1200"><feGaussianBlur stdDeviation="${Math.round(9 * bl)}"/></filter>` +
    `<filter id="b3" filterUnits="userSpaceOnUse" x="-400" y="-400" width="1200" height="1200"><feGaussianBlur stdDeviation="${(2.4 * bl).toFixed(1)}"/></filter>` +
    `<filter id="n" filterUnits="userSpaceOnUse" x="0" y="0" width="400" height="400"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="${i + 3}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .05 0"/></filter>` +
    `</defs>` +
    `<g transform="${sp.top ? "translate(0 400) scale(1 -1)" : ""}${sp.mirror ? ` translate(400 0) scale(-1 1)` : ""}">` +
    `<rect width="400" height="400" fill="url(#t)"/>` +
    `<g filter="url(#b1)">${blobs}</g>` +
    `<path d="${crest}" fill="none" stroke="url(#r)" stroke-width="${rainbow ? 26 : 16}" opacity="${o(0.85)}" filter="url(#b2)"/>` +
    `<path d="${hill}" fill="url(#h)"/>` +
    `<path d="${crest}" fill="none" stroke="url(#r)" stroke-width="${rainbow ? 5 : 2}" opacity="${o(rainbow ? 0.7 : 0.55)}" filter="url(#b3)"/>` +
    (rainbow ? "" : `<ellipse cx="${cx}" cy="${y0 - hh - 3}" rx="80" ry="1.6" fill="#FFFFFF" opacity="${o(0.95)}" filter="url(#b3)"/><ellipse cx="${cx}" cy="${y0 - hh - 2}" rx="150" ry="6" fill="${m1}" opacity="${o(0.45)}" filter="url(#b2)"/>`) +
    `<rect width="400" height="400" fill="url(#v)"/>` +
    `<rect width="400" height="400" filter="url(#n)"/>` +
    `</g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export type CramKind = "exam" | "weak" | "all";
export type PlanDay = {
  day: string; // YYYY-MM-DD
  title: string;
  newCards: number; // neue Karten an diesem Tag
  tasks: string[];
  cram?: CramKind; // Extra-Runde, die an diesem Tag dran ist
  exam?: boolean;
  color: string; // Tagesfarbe: an den Karten und im Lernplan dieselbe
  from: number; // erste Karte (Index in CARDS), die an diesem Tag neu dazukommt
  to: number; // hinter der letzten
};

/** Jeder Lerntag hat seine Farbe, damit man einer Karte ansieht, an welchem Tag sie dran war. */
const DAY_COLORS = ["#F0357F", "#FF6B2C", "#F2B01E", "#4FC98F", "#2FC4E0", "#4C6BFF", "#A56BFF"];
const QUIET_COLOR = "#B9B6AE";

/** Frühester Start des Lernplans (Beginn der Vorbereitung). Wer sich später registriert, startet erst an seinem Registrierungstag. */
export const PLAN_START = "2026-12-07";
/** Neue Karten kommen nur bis zu diesem Abstand vor dem Prüfungstag dazu: danach bleibt Zeit für Wiederholungen. */
export const NEW_CUTOFF_DAYS = 1;

/**
 * Persönlicher Lernplan. Alles richtet sich nach `examDay`: rückwärts davon kommen Klausur-Fokus (E-2), Generalprobe (E-1).
 * Neue Karten kommen bis E-1; Klausur-Fokus und Generalprobe liegen auf den letzten Lerntagen und werden dort mit den neuen Karten zusammengelegt.
 * - auto: ab Registrierung (frühestens PLAN_START) gleichmäßig bis E-1
 * - weekly: Stapel für Stapel (Vorlesungswochen bleiben zusammen)
 * - custom: eigener Start, eigene Lerntage, optional Karten pro Tag
 */
export type PlanMode = "auto" | "weekly" | "custom";
export type PlanConfig = {
  mode: PlanMode;
  examDay: string; // YYYY-MM-DD
  startDay: string | null; // nur custom; sonst Registrierungstag
  studyDays: number[]; // Wochentage mit neuen Karten (0 = So … 6 = Sa)
  cardsPerDay: number | null; // nur custom: Obergrenze neuer Karten pro Tag
  deckDays: Record<string, string> | null; // nur custom: Stapel → Tag, an dem er neu dazukommt (Reihenfolge bleibt erhalten); fehlende Stapel sind noch nicht im Kalender
  updated: number; // ms, zum Zusammenführen Gerät ↔ Cloud
};

export const DEFAULT_PLAN_CONFIG: PlanConfig = { mode: "auto", examDay: DEFAULT_EXAM_DAY, startDay: null, studyDays: [0, 1, 2, 3, 4, 5, 6], cardsPerDay: null, deckDays: null, updated: 0 };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const validDay = (d: unknown): d is string => typeof d === "string" && DAY_RE.test(d) && !Number.isNaN(parseDay(d));

/** Gespeicherte Einstellungen prüfen: Unbrauchbares fällt auf den Standard zurück. */
export function normalizeConfig(raw: unknown): PlanConfig {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const days = Array.isArray(r.studyDays) ? [...new Set(r.studyDays.filter((n): n is number => Number.isInteger(n) && n >= 0 && n <= 6))].sort() : [];
  const cpd = typeof r.cardsPerDay === "number" && r.cardsPerDay >= 1 ? Math.min(Math.round(r.cardsPerDay), 500) : null;
  const dd = r.deckDays && typeof r.deckDays === "object" ? (r.deckDays as Record<string, unknown>) : null;
  const deckDays = dd ? Object.fromEntries(DECKS.filter((d) => validDay(dd[d.id])).map((d) => [d.id, dd[d.id] as string])) : null;
  return {
    mode: r.mode === "weekly" || r.mode === "custom" ? r.mode : "auto",
    examDay: validDay(r.examDay) ? r.examDay : DEFAULT_PLAN_CONFIG.examDay,
    startDay: validDay(r.startDay) ? r.startDay : null,
    studyDays: days.length ? days : DEFAULT_PLAN_CONFIG.studyDays,
    cardsPerDay: cpd,
    deckDays,
    updated: typeof r.updated === "number" ? r.updated : 0,
  };
}

/** Tag `n` Tage nach `day` (lokale Kalendertage, sommerzeitfest). */
export function shiftDay(day: string, n: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(y, m - 1, d + n);
  return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
}
const weekdayOf = (day: string) => new Date(parseDay(day)).getDay();

function shortDeck(d: Deck): string {
  return d.guest ? `Gast ${d.title}` : `W${d.week} ${d.title}`;
}

/** Erste Karte (Index in CARDS) und Ende je Stapel. Die Stapel liegen in CARDS lückenlos hintereinander. */
const DECK_RANGES = new Map<string, { from: number; to: number }>();
CARDS.forEach((c, i) => {
  const r = DECK_RANGES.get(c.deck);
  if (r) r.to = i + 1;
  else DECK_RANGES.set(c.deck, { from: i, to: i + 1 });
});
export function deckRange(id: string): { from: number; to: number } | undefined {
  return DECK_RANGES.get(id);
}

/** Titel aus den Stapeln, die in einem Kartenbereich liegen, z. B. „W1 Intro… (Rest) + Gast Streavent & Medea“. */
function rangeTitle(from: number, to: number): string {
  const parts: string[] = [];
  for (const d of DECKS) {
    const r = DECK_RANGES.get(d.id);
    if (!r) continue;
    const inRange = Math.min(to, r.to) - Math.max(from, r.from);
    if (inRange <= 0) continue;
    const label = shortDeck(d);
    if (inRange === r.to - r.from) parts.push(label);
    else parts.push(`${label} (${r.from >= from ? "Anfang" : r.to <= to ? "Rest" : "Mitte"})`);
  }
  return parts.join(" + ");
}

/** Lerntage mit neuen Karten: von `start` bis E-1, nur gewählte Wochentage. */
export function newCardDays(cfg: PlanConfig, regDay?: string): string[] {
  const last = shiftDay(cfg.examDay, -NEW_CUTOFF_DAYS);
  let start = cfg.mode === "custom" && cfg.startDay ? cfg.startDay : regDay && regDay > PLAN_START ? regDay : PLAN_START;
  if (start > last) start = last;
  const weekdays = cfg.mode === "custom" ? cfg.studyDays : DEFAULT_PLAN_CONFIG.studyDays;
  const days: string[] = [];
  for (let d = start; d <= last; d = shiftDay(d, 1)) if (weekdays.includes(weekdayOf(d))) days.push(d);
  if (!days.length) days.push(last);
  return days;
}

/** Kartenbereiche (Ende je Tag) für `n` Tage: gleichmäßig, oder bei „weekly“ an Stapelgrenzen. */
function splitEnds(n: number, weekly: boolean): number[] {
  const total = CARDS.length;
  if (!weekly) return Array.from({ length: n }, (_, i) => Math.round((total * (i + 1)) / n));
  const deckEnds = DECKS.map((d) => DECK_RANGES.get(d.id)?.to ?? 0).filter((e) => e > 0);
  const ends: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const target = (total * (i + 1)) / n;
    const prev = ends[ends.length - 1] ?? 0;
    const options = deckEnds.filter((e) => e > prev && e < total);
    if (!options.length) break;
    ends.push(options.reduce((a, b) => (Math.abs(b - target) < Math.abs(a - target) ? b : a)));
  }
  ends.push(total);
  return ends;
}

/** Tag je Stapel (in Stapel-Reihenfolge, nie rückwärts). Stapel ohne Tag kommen mit dem Stapel davor. */
function monotoneDeckDays(deckDays: Record<string, string>, first: string, last: string): string[] {
  let prev = first;
  return DECKS.map((d) => {
    let day = deckDays[d.id] ?? prev;
    if (day < first) day = first;
    if (day > last) day = last;
    if (day < prev) day = prev;
    prev = day;
    return day;
  });
}

/**
 * Zuordnung Stapel → Tag für den Kalender. Im Eigenen Plan mit gespeicherter Zuordnung: genau die gesetzten Stapel
 * (fehlende liegen noch im Vorrat). Sonst aus dem berechneten Plan abgeleitet, dann sind alle Stapel gesetzt.
 */
export function effectiveDeckDays(cfg: PlanConfig, regDay?: string): Record<string, string | undefined> {
  if (cfg.mode === "custom" && cfg.deckDays) return cfg.deckDays;
  const plan = buildPlan(cfg, regDay);
  return Object.fromEntries(
    DECKS.map((d) => {
      const r = DECK_RANGES.get(d.id);
      const p = plan.find((x) => x.newCards > 0 && r && r.from >= x.from && r.from < x.to);
      return [d.id, p?.day ?? shiftDay(cfg.examDay, -NEW_CUTOFF_DAYS)];
    }),
  );
}

export function buildPlan(cfg: PlanConfig = DEFAULT_PLAN_CONFIG, regDay?: string): PlanDay[] {
  const total = CARDS.length;
  let days: string[];
  let ends: number[];
  if (cfg.mode === "custom" && cfg.deckDays && Object.keys(cfg.deckDays).length > 0) {
    const all = newCardDays({ ...cfg, studyDays: DEFAULT_PLAN_CONFIG.studyDays }, regDay);
    const per = monotoneDeckDays(cfg.deckDays, all[0], all[all.length - 1]);
    days = [];
    ends = [];
    DECKS.forEach((d, i) => {
      const end = DECK_RANGES.get(d.id)?.to ?? 0;
      if (!end) return;
      if (days[days.length - 1] === per[i]) ends[ends.length - 1] = end;
      else {
        days.push(per[i]);
        ends.push(end);
      }
    });
    if (ends[ends.length - 1] !== total) ends[ends.length - 1] = total;
  } else {
    days = newCardDays(cfg, regDay);
    if (cfg.mode === "custom" && cfg.cardsPerDay) days = days.slice(0, Math.max(1, Math.ceil(total / cfg.cardsPerDay)));
    ends = splitEnds(days.length, cfg.mode === "weekly");
    days = days.slice(0, ends.length);
  }

  const plan: PlanDay[] = [];
  let from = 0;
  days.forEach((day, i) => {
    const to = ends[i];
    const n = to - from;
    const tasks = i === 0 ? [`${n} neue Karten`, "Heute zählt nur der Start"] : ["Alle fälligen Wiederholungen", `${n} neue Karten`];
    if (i === 3) tasks.push("Extra: Schwache Karten (5 Min)");
    if (i === days.length - 1) tasks.push("Danach kennst du jede Karte");
    plan.push({ day, title: rangeTitle(from, to), newCards: n, tasks, color: DAY_COLORS[i % DAY_COLORS.length], from, to });
    from = to;
  });
  const e = cfg.examDay;
  const focusDay = shiftDay(e, -2);
  const rehearsalDay = shiftDay(e, -1);
  const focusTasks = ["Extra-Runde „Klausur-Fokus“", "Extra-Runde „Schwache Karten“ bis alle sitzen"];
  const rehearsalTasks = ["Extra-Runde „Alles“: jede Karte einmal", "Früh schlafen"];
  // Fällt Klausur-Fokus/Generalprobe auf einen Tag mit neuen Karten, bleibt der Tag und bekommt die Extra-Runde dazu
  const merge = (day: string, cram: CramKind, extra: string[]): boolean => {
    const p = plan.find((x) => x.day === day);
    if (!p) return false;
    p.cram = cram;
    p.tasks = [...p.tasks, ...extra];
    return true;
  };
  if (!merge(focusDay, "exam", focusTasks))
    plan.push({ day: focusDay, title: "Klausur-Fokus & Schwachstellen", newCards: 0, cram: "exam", tasks: ["Alle fälligen Wiederholungen", ...focusTasks], color: QUIET_COLOR, from: total, to: total });
  if (!merge(rehearsalDay, "all", rehearsalTasks))
    plan.push({ day: rehearsalDay, title: "Generalprobe", newCards: 0, cram: "all", tasks: ["Alle fälligen Wiederholungen", ...rehearsalTasks], color: QUIET_COLOR, from: total, to: total });
  plan.push({ day: e, title: "Klausur", newCards: 0, exam: true, tasks: ["Morgens nur die fälligen Karten (max. 15 Min)", "Frühstücken, rechtzeitig los – du bist vorbereitet"], color: QUIET_COLOR, from: total, to: total });
  return plan;
}

/** Aktueller Lernplan des Nutzers (wird mit `applyPlanConfig` gesetzt; Standard = bisheriger Plan bis 16.12.2026). */
export let PLAN: PlanDay[] = buildPlan();

/** Plan und Prüfungstag aus den Einstellungen übernehmen. Ändert nur den Plan, nie den Lernstand der Karten. */
export function applyPlanConfig(cfg: PlanConfig, regDay?: string): void {
  setExamDay(cfg.examDay);
  PLAN = buildPlan(cfg, regDay);
}

/** Wie viele neue Karten laut Plan bis einschließlich `day` eingeführt sein sollen. */
export function plannedNewUntil(day: string): number {
  let n = 0;
  for (const p of PLAN) if (p.day <= day) n += p.newCards;
  return Math.min(n, CARDS.length);
}

/** Tage mit neuen Karten ab `day` (inklusive). */
export function newDaysFrom(day: string): number {
  return PLAN.filter((p) => p.newCards > 0 && p.day >= day).length;
}

export function planFor(day: string): PlanDay | undefined {
  return PLAN.find((p) => p.day === day);
}

/** An welchem Plantag eine Karte zum ersten Mal dran ist (und damit ihre Farbe). */
export function dayOfCard(id: string): PlanDay | undefined {
  const i = CARD_INDEX.get(id);
  if (i === undefined) return undefined;
  return PLAN.find((p) => i >= p.from && i < p.to);
}

/** Neue Karten eines Plan-Tages (leer an Tagen ohne neue Karten). */
export function cardsOfDay(day: string): Card[] {
  const p = planFor(day);
  return p ? CARDS.slice(p.from, p.to) : [];
}
