import { CARDS, DECKS, PLAN, deckLabel, type Deck } from "./plan";
import { QUESTIONS, type QStat } from "./questions";
import { lastRating, type CardState, type Rating } from "./srs";
import type { Daily } from "./store";
import { TOPICS, topicOfCard, weekWeight, type Priority } from "./topics";

/** Daten für die Diagramme im Fortschritts-Widget. Alles rein, ohne React, damit es testbar bleibt. */

/* ---------- Punkt-Diagramm: jede Karte / jede Prüfungsfrage ist ein Punkt ---------- */
/** Karten: Farbe = zuletzt gegebene Bewertung (again/hard/good/easy), `seen` = geübt, aber ohne gemerkte Bewertung, `fresh` = neu. */
export type DotStatus = "again" | "hard" | "good" | "easy" | "seen" | "fresh" | "right" | "wrong" | "open";
export type Dot = {
  key: string;
  status: DotStatus;
  /** „sicher“: Karte in der Wiederholung bzw. Frage zuletzt richtig beantwortet */
  solid: boolean;
  /** Klausur-relevant (Karte mit Klausurhinweis, echte Klausurfrage) */
  exam: boolean;
  label: string;
  /** Höhe im Streudiagramm, 0 bis 1. null = noch nicht geübt (liegt im unteren Streifen). */
  y: number | null;
};
export type Weight = { exam: number; practice: number; priority?: Priority };
export type DotRow = {
  key: string;
  label: string;
  sub?: string;
  /** Überschrift, unter der die Zeile einsortiert ist (aufeinanderfolgende Zeilen mit gleicher Gruppe teilen sie sich). */
  group?: string;
  dots: Dot[];
  /** „fertig“: sichere Karten bzw. zuletzt richtige Fragen */
  done: number;
  /** angefangen: Karten, die nicht mehr neu sind, bzw. schon beantwortete Fragen */
  started: number;
  weight?: Weight;
  /** Karten-IDs für eine Extra-Runde (nur bei Karten-Zeilen) */
  ids: string[];
};

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&#39;": "'", "&nbsp;": " " };
/** HTML aus den Karten und Fragen zu einfachem Text, für die Hinweise an den Punkten. */
export function plain(html: string, max = 110): string {
  const t = html
    .replace(/<[^>]*>/g, " ")
    .replace(/&(?:amp|lt|gt|quot|nbsp|#x27|#39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, " ")
    .trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

const alive = (s: CardState | undefined) => !s?.deleted;
const BY_RATING: Record<Rating, DotStatus> = { 1: "again", 2: "hard", 3: "good", 4: "easy" };
const cardStatus = (s: CardState | undefined): DotStatus => {
  if (!s || s.phase === "new") return "fresh";
  const r = lastRating(s);
  return r ? BY_RATING[r] : "seen";
};
const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Wie sicher eine Karte sitzt, 0 bis 1 (null = noch nicht geübt). Im Lernen liegt sie unten, wiederholte Karten steigen mit
 * Leichtigkeit (ease) und Zahl der Wiederholungen und sinken mit jedem Vergessen. Eine Faustregel, kein exakter Messwert.
 */
export function cardScore(s: CardState | undefined): number | null {
  if (!s || s.phase === "new") return null;
  if (s.phase === "learn") return 0.12;
  if (s.phase === "relearn") return 0.08;
  const growth = 0.5 * clamp01((s.ease - 1.3) / 1.5) + 0.5 * clamp01(s.reps / 6);
  return Math.max(0.2, clamp01(0.4 + 0.6 * growth - 0.1 * Math.min(s.lapses, 3)));
}

function cardRow(key: string, label: string, cards: typeof CARDS, states: Record<string, CardState>, extra: Partial<DotRow> = {}): DotRow {
  const live = cards.filter((c) => alive(states[c.id]));
  const dots = live.map<Dot>((c) => ({ key: c.id, status: cardStatus(states[c.id]), solid: states[c.id]?.phase === "review", exam: !!c.exam, label: plain(c.front), y: cardScore(states[c.id]) }));
  return {
    key,
    label,
    dots,
    done: dots.filter((d) => d.solid).length,
    started: dots.filter((d) => d.status !== "fresh").length,
    ids: live.map((c) => c.id),
    ...extra,
  };
}

const shortDeck = (d: Deck) => (d.guest ? d.title : `W${d.week} ${d.title}`);

/** Eine Zeile je Karten-Stapel: erst die Vorlesungen (mit Klausurgewicht der Woche), dann die Gastvorträge. */
export function setRows(states: Record<string, CardState>): DotRow[] {
  const mk = (d: Deck): DotRow =>
    cardRow(d.id, shortDeck(d), CARDS.filter((c) => c.deck === d.id), states, {
      sub: deckLabel(d),
      group: d.guest ? "Gastvorträge" : "Vorlesungen",
      weight: d.guest ? undefined : weekWeight(d.week),
    });
  return [...DECKS.filter((d) => !d.guest), ...DECKS.filter((d) => d.guest)].map(mk);
}

/** Eine Zeile je Klausurthema, mit den bisherigen Klausurfragen als Gewicht. `gap` sortiert nach der größten Lücke zuerst. */
export function topicRows(states: Record<string, CardState>, order: "relevance" | "gap" = "relevance"): DotRow[] {
  const rows = TOPICS.map((t) =>
    cardRow(`t${t.id}`, t.name, CARDS.filter((c) => topicOfCard(c) === t), states, { sub: t.lecture, weight: { exam: t.exam, practice: t.practice, priority: t.priority } }),
  );
  if (order === "relevance") return rows;
  const gap = (r: DotRow) => (r.weight?.exam ?? 0) * (1 - mastery(r)) + (r.weight?.practice ?? 0) * 0.01;
  return [...rows].sort((a, b) => gap(b) - gap(a));
}

const mastery = (r: Pick<DotRow, "done" | "dots">) => (r.dots.length ? r.done / r.dots.length : 1);

/** Eine Zeile je Set für die Prüfungsfragen (Vorlesungswochen, Gäste je Vortrag), jede Frage ein Punkt. */
export function questionRows(quiz: Record<string, QStat>): DotRow[] {
  const guestBySub = new Map(DECKS.filter((d) => d.guest).map((d) => [d.title, d.id]));
  const setOf = (q: (typeof QUESTIONS)[number]): string => (q.topic === "g" ? guestBySub.get(q.sub) ?? "gx" : q.topic);
  const defs = [
    ...DECKS.filter((d) => !d.guest).map((d) => ({ key: d.id, label: shortDeck(d), sub: deckLabel(d), group: "Vorlesungen", weight: weekWeight(d.week) as Weight | undefined })),
    ...DECKS.filter((d) => d.guest).map((d) => ({ key: d.id, label: shortDeck(d), sub: deckLabel(d), group: "Gastvorträge", weight: undefined })),
    { key: "gx", label: "Gäste allgemein", sub: "Fragen zu mehreren Gastvorträgen", group: "Gastvorträge", weight: undefined },
  ];
  return defs.map((def) => {
    const dots = QUESTIONS.filter((q) => setOf(q) === def.key).map<Dot>((q) => {
      const s = quiz[q.id];
      return { key: q.id, status: !s ? "open" : s.last ? "right" : "wrong", solid: !!s?.last, exam: q.kind === "exam", label: plain(q.q), y: s ? s.ok / Math.max(1, s.ok + s.bad) : null };
    });
    return { ...def, dots, done: dots.filter((d) => d.status === "right").length, started: dots.filter((d) => d.status !== "open").length, ids: [] };
  });
}

/** Über alle Gast-Stapel zusammen: wie viele Klausurfragen gab es bisher zu Gastvorträgen? */
export const GUEST_EXAM_WEIGHT = TOPICS.find((t) => t.week === null)!.exam;

/* ---------- Tage-Diagramm ---------- */
export type DayBar = {
  day: string;
  color: string;
  reviews: number;
  correct: number;
  wrong: number;
  /** laut Lernplan neue Karten an diesem Tag und wie viele davon wirklich zum ersten Mal beantwortet wurden */
  planNew: number;
  newDone: number;
  today: boolean;
  future: boolean;
};

export function dayBars(daily: Record<string, Daily>, states: Record<string, CardState>, today: string): DayBar[] {
  const firstDays = new Map<string, number>();
  for (const s of Object.values(states)) {
    if (s.first == null || s.deleted) continue;
    const d = localDay(s.first);
    firstDays.set(d, (firstDays.get(d) ?? 0) + 1);
  }
  return PLAN.map((p) => {
    const d = daily[p.day] ?? { reviews: 0, correct: 0 };
    return {
      day: p.day,
      color: p.color,
      reviews: d.reviews,
      correct: Math.min(d.correct, d.reviews),
      wrong: Math.max(0, d.reviews - d.correct),
      planNew: p.newCards,
      newDone: firstDays.get(p.day) ?? 0,
      today: p.day === today,
      future: p.day > today,
    };
  });
}

function localDay(t: number): string {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ---------- „Nicht vergessen“: Lücken ---------- */
export type Gap = { key: string; title: string; note: string; ids: string[]; tone: "missing" | "thin" };

/**
 * Was der Nutzer noch nicht angefasst hat (Sets mit 0 gesehenen Karten) und Themen mit hoher Klausur-Relevanz, die noch dünn sind.
 */
export function gaps(states: Record<string, CardState>): Gap[] {
  const out: Gap[] = [];
  for (const r of setRows(states)) {
    if (r.dots.length && r.started === 0) out.push({ key: r.key, title: r.label, note: "noch nicht angefangen", ids: r.ids, tone: "missing" });
  }
  const thin = topicRows(states, "gap").filter((r) => {
    const w = r.weight!;
    return (w.priority === "High" || w.priority === "Medium") && r.dots.length > 0 && mastery(r) < 0.5 && w.exam >= 5;
  });
  for (const r of thin.slice(0, 5)) {
    out.push({ key: r.key, title: r.label, note: `${r.weight!.exam}× in Klausuren, erst ${r.done}/${r.dots.length} sicher`, ids: r.ids, tone: "thin" });
  }
  return out;
}
