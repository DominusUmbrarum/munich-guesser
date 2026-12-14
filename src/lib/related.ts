import data from "./related.json";
import { QUESTIONS, type Question } from "./questions";

/** Karteikarte → Prüfungsfragen, die genau ihr Wissen abfragen (erzeugt von scripts/ai/build-related.ts). */
const MAP = (data as { related: Record<string, string[]> }).related;
const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));

export function relatedQuestions(cardId: string): Question[] {
  return (MAP[cardId] ?? []).map((id) => BY_ID.get(id)).filter((q): q is Question => !!q);
}
