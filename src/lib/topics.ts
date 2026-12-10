import { DECK_BY_ID, type Card } from "./plan";

/** Wie wichtig ein Thema in den bisherigen Klausuren war (aus der Auswertung der Altklausuren und Übungssets). */
export type Priority = "High" | "Medium" | "Low";

export type Topic = {
  id: number;
  name: string;
  lecture: string;
  /** Vorlesungswoche; null = Gastvorträge (Sessions 2 bis 12). */
  week: number | null;
  exam: number; // Fragen aus echten Klausuren
  practice: number; // Fragen aus Übungssets
  priority: Priority;
  /** Welche Kartenthemen (Feld `topic` in cards.json) zu diesem Thema gehören. */
  cardTopics: string[];
};

export const TOPICS: Topic[] = [
  { id: 1, name: "Business Model Canvas", lecture: "W4 V2 Business modeling", week: 4, exam: 18, practice: 0, priority: "High", cardTopics: ["Canvas", "Business model", "Multi-sided", "Personio", "Examples"] },
  { id: 2, name: "Guest lectures", lecture: "Sessions 2 to 12", week: null, exam: 17, practice: 0, priority: "High", cardTopics: [] }, // alle Gast-Stapel
  { id: 3, name: "Entrepreneurial teams", lecture: "W5 V3 Teams", week: 5, exam: 13, practice: 7, priority: "High", cardTopics: ["Teams"] },
  { id: 4, name: "Effectuation", lecture: "W2 V3 Decision making", week: 2, exam: 10, practice: 14, priority: "High", cardTopics: ["Effectuation"] },
  { id: 5, name: "Ansoff matrix", lecture: "W6 V2 Strategy", week: 6, exam: 9, practice: 4, priority: "High", cardTopics: ["Ansoff", "Newness"] },
  { id: 6, name: "Opportunity recognition", lecture: "W2 V2 Opportunities", week: 2, exam: 7, practice: 9, priority: "Medium", cardTopics: ["Opportunities", "Knowledge", "Networks", "Environment"] },
  { id: 7, name: "Creativity techniques", lecture: "W2 V2 Opportunities", week: 2, exam: 7, practice: 6, priority: "Medium", cardTopics: ["Creativity"] },
  { id: 8, name: "Big Five / personality", lecture: "W1 V2 Personality", week: 1, exam: 7, practice: 5, priority: "Medium", cardTopics: ["Personality & Big Five"] },
  { id: 9, name: "Design thinking", lecture: "W3 V2 Design thinking", week: 3, exam: 7, practice: 0, priority: "Medium", cardTopics: ["Design thinking"] },
  { id: 10, name: "Sustainable / social / eco", lecture: "W7 V2+V3", week: 7, exam: 7, practice: 0, priority: "Medium", cardTopics: ["Environmental", "Social", "Overview", "Classify"] },
  { id: 11, name: "Prototyping", lecture: "W3 V3 Prototyping", week: 3, exam: 6, practice: 3, priority: "Medium", cardTopics: ["Prototyping"] },
  { id: 12, name: "Finance", lecture: "W5 V2 Finance", week: 5, exam: 5, practice: 0, priority: "Medium", cardTopics: ["Finance"] },
  { id: 13, name: "Internationalization", lecture: "W6 V3 Internationalization", week: 6, exam: 4, practice: 25, priority: "Medium", cardTopics: ["International"] },
  { id: 14, name: "Passion", lecture: "W1 V2 Personality", week: 1, exam: 4, practice: 3, priority: "Medium", cardTopics: ["Passion"] },
  { id: 15, name: "Schumpeter & GDP graph", lecture: "W1 V1 Eight questions", week: 1, exam: 4, practice: 0, priority: "Medium", cardTopics: ["Economy & Schumpeter"] },
  { id: 16, name: "Risk vs. uncertainty", lecture: "W2 V3 Decision making", week: 2, exam: 3, practice: 1, priority: "Low", cardTopics: ["Decisions"] },
  { id: 17, name: "Definition", lecture: "W1 V1 Eight questions", week: 1, exam: 2, practice: 1, priority: "Low", cardTopics: ["What is Entrepreneurship", "Corporate Entrepreneurship"] },
  { id: 18, name: "Greiner model", lecture: "W6 V2 Strategy", week: 6, exam: 2, practice: 0, priority: "Low", cardTopics: ["Growth"] },
  { id: 19, name: "Entry strategies", lecture: "W6 V2 Strategy", week: 6, exam: 1, practice: 5, priority: "Low", cardTopics: ["Entry"] },
  { id: 20, name: "Motives", lecture: "W1 V2 Personality", week: 1, exam: 1, practice: 2, priority: "Low", cardTopics: ["Motives"] },
  { id: 21, name: "Affect", lecture: "W1 V2 Personality", week: 1, exam: 0, practice: 0, priority: "Low", cardTopics: ["Affect & Emotions"] },
];

export const GUEST_TOPIC = TOPICS[1];

const BY_CARD_TOPIC = new Map<string, Topic>();
for (const t of TOPICS) for (const c of t.cardTopics) BY_CARD_TOPIC.set(c, t);

/** Zu welchem Klausurthema eine Karte gehört (Gast-Karten immer zu „Guest lectures“). */
export function topicOfCard(c: Card): Topic | undefined {
  if (DECK_BY_ID.get(c.deck)?.guest) return GUEST_TOPIC;
  return BY_CARD_TOPIC.get(c.topic);
}

/** Klausurgewicht einer Vorlesungswoche: Summe der Fragen aller Themen, die dort unterrichtet werden. */
export function weekWeight(week: number): { exam: number; practice: number } {
  return TOPICS.filter((t) => t.week === week).reduce((a, t) => ({ exam: a.exam + t.exam, practice: a.practice + t.practice }), { exam: 0, practice: 0 });
}

export const MAX_EXAM = Math.max(...TOPICS.map((t) => t.exam));
export const PRIORITY_LABEL: Record<Priority, string> = { High: "Hoch", Medium: "Mittel", Low: "Niedrig" };
