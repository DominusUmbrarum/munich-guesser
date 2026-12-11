import { CARDS, plannedNewUntil } from "./plan";
import { QUESTIONS, type QStat } from "./questions";
import type { CardState } from "./srs";
import type { Daily } from "./store";

export type Progress = {
  cards: { total: number; fresh: number; learning: number; solid: number };
  quiz: { total: number; right: number; wrong: number; open: number };
  /** Gesamtfortschritt in Prozent: je zur Hälfte sicher gewusste Karten und zuletzt richtig beantwortete Prüfungsfragen. */
  pct: number;
  /** Karten, die laut Lernplan bis heute eingeführt sein sollten, und wie viele es wirklich sind. */
  plan: { planned: number; seen: number };
  answers: number;
  studyDays: number;
};

const share = (a: number, b: number) => (b > 0 ? a / b : 0);

/** Gesamtstand eines Nutzers aus Lernstand, Quiz-Statistik und Tageszählern. Gelöschte Karten zählen nirgends mit. */
export function overallProgress(states: Record<string, CardState>, quiz: Record<string, QStat>, daily: Record<string, Daily>, today: string): Progress {
  let total = 0;
  let learning = 0;
  let solid = 0;
  for (const c of CARDS) {
    const s = states[c.id];
    if (s?.deleted) continue;
    total++;
    if (!s || s.phase === "new") continue;
    if (s.phase === "review") solid++;
    else learning++;
  }
  const seen = learning + solid;

  let right = 0;
  let wrong = 0;
  for (const q of QUESTIONS) {
    const s = quiz[q.id];
    if (!s) continue;
    if (s.last) right++;
    else wrong++;
  }
  const qTotal = QUESTIONS.length;

  const days = Object.values(daily);
  return {
    cards: { total, fresh: total - seen, learning, solid },
    quiz: { total: qTotal, right, wrong, open: qTotal - right - wrong },
    pct: Math.round((share(solid, total) + share(right, qTotal)) * 50),
    plan: { planned: Math.min(plannedNewUntil(today), total), seen },
    answers: days.reduce((n, d) => n + d.reviews, 0),
    studyDays: days.filter((d) => d.reviews > 0).length,
  };
}

/** Text zum Stand gegenüber dem Lernplan. */
export function planLine(p: Progress["plan"]): { text: string; tone: "ok" | "warn" } {
  const d = p.seen - p.planned;
  if (d >= 0) return { text: d === 0 ? "genau im Plan" : `${d} ${d === 1 ? "Karte" : "Karten"} vor dem Plan`, tone: "ok" };
  return { text: `${-d} ${d === -1 ? "Karte" : "Karten"} hinter dem Plan`, tone: "warn" };
}
