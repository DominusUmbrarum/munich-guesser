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

/** Drei Lichtfarben je Stapel. Jeder Stapel hat seine eigene Stimmung, damit man ihn an der Farbe erkennt. */
const DECK_LIGHTS: [string, string, string][] = [
  ["#FF2E7E", "#FF7A3D", "#B46BFF"], // W1 Intro: Magenta · Orange · Flieder
  ["#8B5CFF", "#FF4FA3", "#4C6BFF"], // Gast: Violett · Pink · Blau
  ["#FF5A1F", "#FFC02E", "#FF2E5B"], // W2: Orange · Gold · Rot
  ["#F5D90A", "#9BE04A", "#FF9F1C"], // Gast: Gelb · Limette · Bernstein
  ["#2FD27A", "#1FD1C1", "#B6F23C"], // W3: Grün · Türkis · Limette
  ["#14C8E8", "#3A8DFF", "#3AF0B3"], // Gast: Cyan · Blau · Mint
  ["#2F6BFF", "#18D0FF", "#8B5CFF"], // W4: Kobalt · Cyan · Violett
  ["#5B3CFF", "#C86BFF", "#2FC4E0"], // Gast: Indigo · Orchidee · Türkis
  ["#B13CFF", "#FF3FA0", "#FF8A3D"], // W5: Purpur · Pink · Orange
  ["#FF3B3B", "#FF8A3D", "#FFD43B"], // Gast: Rot · Orange · Gelb
  ["#18D6A0", "#FFD43B", "#4C8DFF"], // W6: Smaragd · Gelb · Blau
  ["#4FB8FF", "#B58BFF", "#FF7BC8"], // Gast: Himmel · Flieder · Rosa
  ["#7DE04A", "#14C8B0", "#F2D13A"], // W7: Grün · Türkis · Gelb
];
export function deckLights(id: string): [string, string, string] {
  const i = DECKS.findIndex((d) => d.id === id);
  return i < 0 ? ["#B9B6AE", "#B9B6AE", "#B9B6AE"] : DECK_LIGHTS[i % DECK_LIGHTS.length];
}
type AuraKind = "mono" | "rainbow";
type AuraEdge = "bottom" | "top" | "left" | "right";
/** Stil, Kante und Lage des Hügels je Stapel: gleiche Bildsprache, aber nicht überall gleich ausgerichtet. */
const DECK_AURA: [AuraKind, AuraEdge, number][] = [
  ["rainbow", "bottom", 62],
  ["mono", "bottom", 40],
  ["rainbow", "right", 55],
  ["mono", "left", 45],
  ["rainbow", "bottom", 30],
  ["mono", "top", 60],
  ["mono", "bottom", 55],
  ["rainbow", "left", 40],
  ["rainbow", "bottom", 72],
  ["mono", "right", 38],
  ["rainbow", "top", 35],
  ["mono", "bottom", 66],
  ["rainbow", "left", 60],
];

/** Stil und Kante eines Stapels (für Tests und Anzeige). */
export function deckAuraSpec(id: string): { kind: AuraKind; edge: AuraEdge } {
  const i = DECKS.findIndex((d) => d.id === id);
  const [kind, edge] = DECK_AURA[(i < 0 ? 0 : i) % DECK_AURA.length];
  return { kind, edge };
}

/**
 * Licht-Verlauf nach der Vorlage, als SVG: tiefdunkler Grund, ein weicher dunkler Hügel mit hellem Saum,
 * darüber ein stark verwischtes Farblicht, das an der Hügelkante entlangläuft, und leichtes Korn.
 * `rainbow` läuft durch drei Farben, `mono` ist ein Farbton mit feinem hellem Horizont.
 * Wird als `background-image` gesetzt, mit `background-size: 100% 100%`. Die Kante wechselt je Stapel. `k` skaliert die Stärke.
 */
export function deckAura(id: string, k = 1): string {
  const i = DECKS.findIndex((d) => d.id === id);
  const [c0, c1, c2] = deckLights(id);
  const [kind, edge, u] = DECK_AURA[(i < 0 ? 0 : i) % DECK_AURA.length];
  const rot = { bottom: 0, top: 180, left: 90, right: -90 }[edge];
  const align = { bottom: "xMidYMax", top: "xMidYMin", left: "xMinYMid", right: "xMaxYMid" }[edge];
  const o = (x: number) => Math.max(0, Math.min(1, x * k)).toFixed(2);
  const cx = Math.round(60 + (u / 100) * 280); // Lage des Hügels entlang der Kante
  const rainbow = kind === "rainbow";
  const side = edge === "left" || edge === "right"; // an den Seiten ist die Kachel schmal: Hügel flacher
  const y0 = (rainbow ? 332 : 352) + (side ? 22 : 0); // Höhe der Hügelkante
  const h = (rainbow ? 62 : 14) * (side ? 0.55 : 1); // Höhe des Hügels
  const w = rainbow ? 120 : 190;
  const hill = `M-40 ${y0 + 34} C ${cx - w - 90} ${y0 + 30} ${cx - w} ${y0 - h} ${cx} ${y0 - h} C ${cx + w} ${y0 - h} ${cx + w + 60} ${y0 + 18} 460 ${y0 + 22} L 460 460 L -40 460 Z`;
  const edgePath = `M-40 ${y0 + 34} C ${cx - w - 90} ${y0 + 30} ${cx - w} ${y0 - h} ${cx} ${y0 - h} C ${cx + w} ${y0 - h} ${cx + w + 60} ${y0 + 18} 460 ${y0 + 22}`;
  const stops = rainbow
    ? `<stop offset="0" stop-color="${c0}"/><stop offset=".3" stop-color="${c1}"/><stop offset=".62" stop-color="${c2}"/><stop offset="1" stop-color="${c0}"/>`
    : `<stop offset="0" stop-color="${c0}"/><stop offset=".5" stop-color="${c1}"/><stop offset="1" stop-color="${c0}"/>`;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" preserveAspectRatio="${align} slice">` +
    `<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="-40" y1="0" x2="440" y2="0">${stops}</linearGradient>` +
    `<linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset=".35" stop-color="${c0}" stop-opacity="0"/><stop offset="1" stop-color="${c0}" stop-opacity="${o(rainbow ? 0.1 : 0.55)}"/></linearGradient>` +
    `<filter id="b1" filterUnits="userSpaceOnUse" x="-300" y="-300" width="1000" height="1000"><feGaussianBlur stdDeviation="${rainbow ? 34 : 40}"/></filter>` +
    `<filter id="b2" filterUnits="userSpaceOnUse" x="-300" y="-300" width="1000" height="1000"><feGaussianBlur stdDeviation="11"/></filter>` +
    `<filter id="b3" filterUnits="userSpaceOnUse" x="-300" y="-300" width="1000" height="1000"><feGaussianBlur stdDeviation="1.4"/></filter>` +
    `<filter id="n" filterUnits="userSpaceOnUse" x="0" y="0" width="400" height="400"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="${i + 3}"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 .045 0"/></filter></defs>` +
    `<g transform="rotate(${rot} 200 200)">` +
    `<rect width="400" height="400" fill="url(#t)"/>` +
    `<path d="${edgePath}" fill="none" stroke="url(#g)" stroke-width="${rainbow ? 130 : 150}" opacity="${o(rainbow ? 0.75 : 0.9)}" filter="url(#b1)"/>` +
    `<path d="${edgePath}" fill="none" stroke="url(#g)" stroke-width="${rainbow ? 34 : 26}" opacity="${o(0.95)}" filter="url(#b2)"/>` +
    `<path d="${hill}" fill="#07080D" opacity=".97" filter="url(#b3)"/>` +
    `<path d="${edgePath}" fill="none" stroke="${rainbow ? "url(#g)" : "#FFFFFF"}" stroke-width="${rainbow ? 3 : 1.6}" opacity="${o(rainbow ? 0.9 : 0.95)}" filter="url(#b3)"/>` +
    (rainbow ? `<path d="${edgePath}" fill="none" stroke="#FFF1DD" stroke-width="1" opacity="${o(0.5)}" filter="url(#b3)"/>` : "") +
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
