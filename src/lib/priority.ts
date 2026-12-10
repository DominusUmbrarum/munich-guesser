import type { Card } from "./plan";
import { lastRating, type CardState } from "./srs";

/**
 * Reihenfolge der Wiederholung: erst Wackelkandidaten, dann Klausur-Hits, dann Knackpunkte, zuletzt der Rest.
 * Neue Karten kommen erst danach (kein Mischen von Wiederholung und Neuem).
 */
export type Lane = "weak" | "exam" | "hard" | "rest";
export type Section = Lane | "new";

export const LANES: Lane[] = ["weak", "exam", "hard", "rest"];
export const SECTION_LABEL: Record<Section, string> = {
  weak: "Wackelkandidaten",
  exam: "Klausur-Hits",
  hard: "Knackpunkte",
  rest: "Routine",
  new: "Neue Karten",
};
export const SECTION_HINT: Record<Section, string> = {
  weak: "Hier hast du zuletzt gepatzt",
  exam: "Kam schon in Klausuren dran",
  hard: "Inhaltlich knifflig",
  rest: "Sitzt eigentlich",
  new: "Heute neu dazu",
};

/** Inhaltlich schwere Themen (Stapel|Thema): Konzepte, die man leicht verwechselt oder anwenden muss. Hier einfach ergänzen. */
const HARD_TOPICS = new Set([
  "w1|Personality & Big Five",
  "w2|Opportunities",
  "w2|Knowledge",
  "w2|Networks",
  "w2|Environment",
  "w2|Creativity",
  "w2|Decisions",
  "w2|Effectuation",
  "w3|Design thinking",
  "w3|Prototyping",
  "w4|Canvas",
  "w4|Multi-sided",
  "w5|Finance",
  "w5|Teams",
  "w6|Entry",
  "w6|Ansoff",
  "w6|International",
  "w7|Classify",
]);

export const isHard = (c: Card) => HARD_TOPICS.has(`${c.deck}|${c.topic}`);
export const isExamRelevant = (c: Card) => c.exam.trim().length > 0;

/** Schwach: schon mal vergessen, zuletzt Nochmal/Schwer oder niedrige Leichtigkeit. */
export function isWeak(s: CardState): boolean {
  if (s.phase === "relearn" || s.lapses > 0 || s.ease < 2.5 - 0.01) return true;
  const r = lastRating(s);
  return r === 1 || r === 2;
}

export function laneOf(c: Card, s: CardState): Lane {
  if (isWeak(s)) return "weak";
  if (isExamRelevant(c)) return "exam";
  if (isHard(c)) return "hard";
  return "rest";
}

/** Bereich einer Karte für die Anzeige oben: Neue und Lernschritte neuer Karten zählen zu „Neue Karten“. */
export function sectionOf(c: Card, s: CardState): Section {
  if (s.phase === "new" || s.phase === "learn") return "new";
  return laneOf(c, s);
}

/** Sortierschlüssel innerhalb der Wiederholung: Bereich, dann öfter vergessen, dann früher fällig. */
export function reviewRank(c: Card, s: CardState, due: number): [number, number, number] {
  return [LANES.indexOf(laneOf(c, s)), -s.lapses, due];
}

export function rankLess(a: [number, number, number], b: [number, number, number]): boolean {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] < b[i];
  return false;
}
