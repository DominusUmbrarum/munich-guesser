import type { Card } from "./plan";
import { lastRating, type CardState } from "./srs";

/**
 * Schwache Karte: nur bei wiederholtem Scheitern, nicht schon nach einem einzelnen Patzer. Muster (eines genügt):
 * - mindestens 2× vergessen („Nochmal“ im Wiederholen), oder
 * - Leichtigkeit auf 2,1 oder darunter gefallen (rund 3× „Schwer“ netto, Start 2,5), oder
 * - schon mal vergessen und die letzte Bewertung war wieder Nochmal/Schwer bzw. die Karte steckt gerade im Neu-Lernen.
 * Neue Karten und normale Lernschritte zählen nie.
 */
export const WEAK_MIN_LAPSES = 2;
export const WEAK_MAX_EASE = 2.1;
export function isWeak(s: CardState | null | undefined): boolean {
  if (!s || s.phase === "new" || s.phase === "learn") return false;
  if (s.lapses >= WEAK_MIN_LAPSES || s.ease <= WEAK_MAX_EASE + 0.001) return true;
  if (s.lapses >= 1) {
    const r = lastRating(s);
    return s.phase === "relearn" || r === 1 || r === 2;
  }
  return false;
}

export type CardTag = { key: "exam" | "weak"; label: string; color: string };

/** Die Sammlungen der Extra-Runden als Markierung auf der Karte („Alles einmal“ betrifft jede Karte und wird nicht markiert). */
export function cardTags(card: Card, state: CardState | null | undefined): CardTag[] {
  const tags: CardTag[] = [];
  if (card.exam) tags.push({ key: "exam", label: "Klausur-Fokus", color: "#FFC83D" });
  // „Schwache Karte“ nur mit echtem Klausurbezug (die Karte kam schon in einer Klausur dran).
  if (card.exam.trim().length > 0 && isWeak(state)) tags.push({ key: "weak", label: "Schwache Karte", color: "#C77DFF" });
  return tags;
}
