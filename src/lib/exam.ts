import { QUESTIONS, shuffle, type Question } from "./questions";

export const EXAM_COUNT = 50;
export const EXAM_SECONDS = 3600;
/** Anteil echter Altklausur-Fragen in einer Probeklausur (der Rest sind Übungsfragen). */
export const EXAM_REAL_SHARE = 0.6;
export const PASS_RATE = 0.5;

/** Mischt die Antwortoptionen und rechnet den Index der richtigen Antwort um. */
export function shuffleOptions(q: Question): Question {
  const order = shuffle(q.opts.map((_, i) => i));
  return { ...q, opts: order.map((i) => q.opts[i]), ans: order.indexOf(q.ans) };
}

/**
 * Zieht eine neue Probeklausur: bevorzugt echte Altklausur-Fragen, mit Übungsfragen aufgefüllt,
 * Reihenfolge und Antwortoptionen gemischt. Jeder Aufruf liefert eine andere Klausur.
 */
export function buildExam(pool: Question[] = QUESTIONS, count = EXAM_COUNT): Question[] {
  const real = shuffle(pool.filter((q) => q.kind === "exam"));
  const practice = shuffle(pool.filter((q) => q.kind === "practice"));
  const wantReal = Math.min(real.length, Math.round(count * EXAM_REAL_SHARE));
  let picked = [...real.slice(0, wantReal), ...practice.slice(0, count - wantReal)];
  // zu wenige Übungsfragen: mit weiteren echten auffüllen
  if (picked.length < count) picked = [...picked, ...real.slice(wantReal, wantReal + count - picked.length)];
  return shuffle(picked).map(shuffleOptions);
}

export type ExamGrade = { correct: number; wrong: number; open: number; total: number; pct: number; passed: boolean };

/** `answers[i]` ist der gewählte Optionsindex der i-ten Frage oder null (offen). */
export function gradeExam(questions: Question[], answers: (number | null)[]): ExamGrade {
  let correct = 0;
  let wrong = 0;
  let open = 0;
  questions.forEach((q, i) => {
    const a = answers[i];
    if (a === null || a === undefined) open++;
    else if (a === q.ans) correct++;
    else wrong++;
  });
  const total = questions.length;
  const pct = total ? Math.round((correct / total) * 100) : 0;
  return { correct, wrong, open, total, pct, passed: total > 0 && correct / total >= PASS_RATE };
}

export function remainingMs(deadline: number, now: number): number {
  return Math.max(0, deadline - now);
}

export function formatClock(ms: number): string {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
