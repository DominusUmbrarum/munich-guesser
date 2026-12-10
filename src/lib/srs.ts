// Vereinfachter Anki-Algorithmus (SM-2 mit Lernschritten), angepasst an einen festen Prüfungstermin:
// Intervalle werden so gedeckelt, dass jede Karte vor der Klausur mindestens noch einmal drankommt.

export type Rating = 1 | 2 | 3 | 4; // Nochmal, Schwer, Gut, Einfach
export type Phase = "new" | "learn" | "review" | "relearn";

export type CardState = {
  phase: Phase;
  due: number; // ms
  ivl: number; // Tage (nur review/relearn)
  ease: number;
  reps: number;
  lapses: number;
  step: number;
  first: number | null; // Zeitpunkt der ersten Antwort (ms)
  updated: number; // ms, zum Zusammenführen Gerät ↔ Cloud
  deleted?: boolean; // vom Nutzer gelöscht: taucht nirgends mehr auf
  last?: Rating; // zuletzt gegebene Bewertung (Nochmal/Schwer/Gut/Einfach), färbt die Punkte im Fortschritt
};

export const MIN = 60_000;
export const DAY = 86_400_000;
const LEARN_STEPS = [1 * MIN, 10 * MIN];
const RELEARN_STEP = 10 * MIN;
const START_EASE = 2.5;

export const DEFAULT_EXAM_DAY = "2026-12-16";
/** Prüfungstag: Anker des ganzen Plans. Kommt aus dem Lernplan des Nutzers (siehe `applyPlanConfig` in plan.ts), Standard 16.12.2026. */
export let EXAM_DAY = DEFAULT_EXAM_DAY;
export function setExamDay(day: string): void {
  EXAM_DAY = day;
}

export function newState(): CardState {
  return { phase: "new", due: 0, ivl: 0, ease: START_EASE, reps: 0, lapses: 0, step: 0, first: null, updated: 0 };
}

/** Lokales Datum als YYYY-MM-DD. */
export function dayKey(t: number | Date = Date.now()): string {
  const d = new Date(t);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

/** Lokale Mitternacht des Tages, der `days` Tage nach `t` liegt. */
export function startOfDay(t: number, days = 0): number {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function parseDay(key: string): number {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d).getTime();
}

/** Ganze Kalendertage von `now` bis zum Klausurtag (0 = Klausur ist heute). */
export function daysUntilExam(now: number): number {
  return Math.round((parseDay(EXAM_DAY) - startOfDay(now)) / DAY);
}

/** Längstes sinnvolles Intervall: Die Karte soll vor der Klausur noch einmal kommen. */
export function maxInterval(now: number): number {
  const left = daysUntilExam(now);
  if (left <= 0) return 36500;
  return Math.max(1, Math.floor(left / 2));
}

function clampIvl(ivl: number, now: number): number {
  return Math.max(1, Math.min(Math.round(ivl), maxInterval(now)));
}

function reviewAt(now: number, ivl: number): number {
  return startOfDay(now, ivl) + 4 * 3600_000; // ab 4 Uhr morgens fällig
}

/**
 * Fälligkeit unter Berücksichtigung des Klausurtermins: Wiederholungen, die früher (bei mehr Restzeit)
 * zu weit nach hinten gelegt wurden, werden auf das aktuell maximale Intervall vorgezogen.
 */
export function effectiveDue(s: CardState, now: number): number {
  if (s.phase !== "review") return s.due;
  return Math.min(s.due, reviewAt(now, maxInterval(now)));
}

export function answer(prev: CardState, rating: Rating, now: number): CardState {
  const s: CardState = { ...prev, reps: prev.reps + 1, first: prev.first ?? now, updated: now, last: rating };

  if (s.phase === "new" || s.phase === "learn") {
    s.phase = "learn";
    if (rating === 1) {
      s.step = 0;
      s.due = now + LEARN_STEPS[0];
    } else if (rating === 2) {
      s.due = now + (s.step === 0 ? (LEARN_STEPS[0] + LEARN_STEPS[1]) / 2 : LEARN_STEPS[s.step]);
    } else if (rating === 3) {
      s.step += 1;
      if (s.step >= LEARN_STEPS.length) return graduate(s, 1, now);
      s.due = now + LEARN_STEPS[s.step];
    } else {
      return graduate(s, 3, now);
    }
    return s;
  }

  if (s.phase === "relearn") {
    if (rating === 1) {
      s.due = now + RELEARN_STEP;
      return s;
    }
    s.phase = "review";
    s.ivl = clampIvl(rating === 4 ? s.ivl + 1 : s.ivl, now);
    s.due = reviewAt(now, s.ivl);
    return s;
  }

  // review
  if (rating === 1) {
    s.lapses += 1;
    s.ease = Math.max(1.3, s.ease - 0.2);
    s.ivl = Math.max(1, Math.round(s.ivl * 0.5));
    s.phase = "relearn";
    s.step = 0;
    s.due = now + RELEARN_STEP;
    return s;
  }
  if (rating === 2) {
    s.ease = Math.max(1.3, s.ease - 0.15);
    s.ivl = clampIvl(Math.max(s.ivl + 1, s.ivl * 1.2), now);
  } else if (rating === 3) {
    s.ivl = clampIvl(Math.max(s.ivl + 1, s.ivl * s.ease), now);
  } else {
    s.ease += 0.15;
    s.ivl = clampIvl(Math.max(s.ivl + 2, s.ivl * s.ease * 1.3), now);
  }
  s.due = reviewAt(now, s.ivl);
  return s;
}

function graduate(s: CardState, ivl: number, now: number): CardState {
  s.phase = "review";
  s.step = 0;
  s.ivl = clampIvl(ivl, now);
  s.due = reviewAt(now, s.ivl);
  return s;
}

/** Kurze Beschriftung wie bei Anki: „<1 Min“, „10 Min“, „3 T“. */
export function previewLabel(prev: CardState, rating: Rating, now: number): string {
  const next = answer(prev, rating, now);
  const ms = next.due - now;
  if (ms < MIN) return "<1 Min";
  if (ms < 3600_000) return `${Math.round(ms / MIN)} Min`;
  if (next.phase === "review") return `${next.ivl} T`;
  return `${Math.round(ms / 3600_000)} Std`;
}

/** Gilt als „sitzt“: aus der Lernphase raus und nicht gerade vergessen. */
export function isSolid(s: CardState | undefined): boolean {
  return !!s && s.phase === "review";
}

/**
 * Zuletzt gegebene Bewertung. Karten, die vor Einführung des Feldes `last` beantwortet wurden, haben keine gespeicherte:
 * Dann wird sie aus dem Stand geschätzt (Lernschritt und Abstand bis zur Fälligkeit, Leichtigkeit, Vergessen). Eine Schätzung,
 * sobald die Karte wieder drankommt, steht die echte Bewertung drin.
 */
export function lastRating(s: CardState): Rating | null {
  if (s.last) return s.last;
  if (s.phase === "new" || s.reps === 0) return null;
  if (s.phase === "relearn") return 1;
  if (s.phase === "learn") {
    if (s.step >= 1) return 3;
    return s.due - s.updated < 3 * MIN ? 1 : 2; // 1 Min = Nochmal, 5,5 Min = Schwer
  }
  if (s.ease > START_EASE + 0.01) return 4;
  if (s.ease < START_EASE - 0.01) return 2;
  return 3;
}
