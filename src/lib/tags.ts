import type { Card } from "./plan";
import type { CardState } from "./srs";

/** Schwache Karte: schon mal vergessen, niedrige Leichtigkeit oder gerade in der Lernphase. */
export function isWeak(s: CardState | null | undefined): boolean {
  return !!s && s.phase !== "new" && (s.lapses > 0 || s.ease < 2.5 || s.phase === "learn" || s.phase === "relearn");
}

export type CardTag = { key: "exam" | "weak"; label: string; color: string };

/** Die Sammlungen der Extra-Runden als Markierung auf der Karte („Alles einmal“ betrifft jede Karte und wird nicht markiert). */
export function cardTags(card: Card, state: CardState | null | undefined): CardTag[] {
  const tags: CardTag[] = [];
  if (card.exam) tags.push({ key: "exam", label: "Klausur-Fokus", color: "#FFC83D" });
  if (isWeak(state)) tags.push({ key: "weak", label: "Schwache Karte", color: "#C77DFF" });
  return tags;
}
