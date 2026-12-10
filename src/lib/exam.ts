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

/** Gespeicherter Stand einer laufenden Probeklausur (localStorage). */
export type ExamSave = { v: 1; questions: Question[]; answers: (number | null)[]; i: number; deadline: number };

export const examKey = (uid: string) => `eship-exam:${uid}`;

/** Liest einen gespeicherten Stand; liefert null bei Müll oder abgelaufener Zeit. */
export function parseExamSave(raw: string | null, now: number): ExamSave | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw) as ExamSave;
    if (s?.v !== 1 || !Array.isArray(s.questions) || !Array.isArray(s.answers)) return null;
    if (!s.questions.length || s.answers.length !== s.questions.length) return null;
    if (typeof s.deadline !== "number" || s.deadline <= now) return null;
    if (!Number.isInteger(s.i) || s.i < 0 || s.i >= s.questions.length) return null;
    for (let k = 0; k < s.questions.length; k++) {
      const q = s.questions[k];
      const a = s.answers[k];
      if (!q || !Array.isArray(q.opts) || typeof q.q !== "string" || !Number.isInteger(q.ans) || q.ans < 0 || q.ans >= q.opts.length) return null;
      if (a !== null && !(Number.isInteger(a) && a >= 0 && a < q.opts.length)) return null;
    }
    return s;
  } catch {
    return null;
  }
}
