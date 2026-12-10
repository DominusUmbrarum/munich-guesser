import { QUESTIONS, TOPICS, type QStat } from "./questions";

export const MIN_ANSWERED = 3;

export type TopicRadar = {
  id: string;
  label: string;
  sub: string;
  total: number; // Fragen im Thema
  answered: number; // davon schon mindestens einmal beantwortet
  open: number; // nie beantwortet oder zuletzt falsch
  rate: number | null; // Trefferquote 0…1, null = zu wenig Daten
};

/** Trefferquote je Thema aus der Quiz-Statistik (Quiz und Probeklausur zählen beide). */
export function topicRadar(quiz: Record<string, QStat>): TopicRadar[] {
  return TOPICS.map((t) => {
    let ok = 0;
    let bad = 0;
    let answered = 0;
    let open = 0;
    let total = 0;
    for (const q of QUESTIONS) {
      if (q.topic !== t.id) continue;
      total++;
      const s = quiz[q.id];
      if (s && s.ok + s.bad > 0) {
        answered++;
        ok += s.ok;
        bad += s.bad;
      }
      if (!s || !s.last) open++;
    }
    const n = ok + bad;
    return { id: t.id, label: t.label, sub: t.sub, total, answered, open, rate: answered >= MIN_ANSWERED && n > 0 ? ok / n : null };
  });
}

/** Schwächstes Thema zuerst; Themen ohne genug Daten kommen ans Ende. */
export function weakestFirst(rows: TopicRadar[]): TopicRadar[] {
  return [...rows].sort((a, b) => {
    if (a.rate === null && b.rate === null) return b.open - a.open;
    if (a.rate === null) return 1;
    if (b.rate === null) return -1;
    return a.rate - b.rate || b.open - a.open;
  });
}
