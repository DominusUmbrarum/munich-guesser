import { CARDS, newDaysFrom, plannedNewUntil, type Card } from "./plan";
import { dayKey, effectiveDue, newState, startOfDay, type CardState } from "./srs";

export { newState };

const LEARN_AHEAD = 20 * 60_000; // wie Anki: Lernkarten bis 20 Min im Voraus zeigen, wenn sonst nichts da ist

export type Counts = { newLeft: number; learn: number; review: number };

export function stateOf(states: Record<string, CardState>, id: string): CardState {
  return states[id] ?? newState();
}

/**
 * Neue Karten für heute. Nach Plan – wer hinterherhängt, bekommt den Rückstand gleichmäßig
 * auf die restlichen Plan-Tage verteilt statt alles auf einmal. Plus selbst gewählte Extra-Karten.
 */
export function newQuota(states: Record<string, CardState>, now: number, extra: number): number {
  const today = dayKey(now);
  let introduced = 0;
  let beforeToday = 0;
  for (const c of CARDS) {
    const s = states[c.id];
    if (s?.deleted) {
      introduced++; // gelöschte Karten zählen als „erledigt“, damit das Tagesziel nicht wächst
      continue;
    }
    if (!s || s.phase === "new") continue;
    introduced++;
    if (s.first != null && dayKey(s.first) < today) beforeToday++;
  }
  const daysLeft = newDaysFrom(today);
  const spread = daysLeft > 0 ? beforeToday + Math.ceil((CARDS.length - beforeToday) / daysLeft) : CARDS.length;
  const target = Math.min(CARDS.length, Math.min(plannedNewUntil(today), spread) + extra);
  return Math.max(0, target - introduced);
}

export function counts(states: Record<string, CardState>, now: number, extra: number): Counts {
  const endOfDay = startOfDay(now, 1);
  let learn = 0;
  let review = 0;
  for (const c of CARDS) {
    const s = states[c.id];
    if (!s || s.deleted || s.phase === "new") continue;
    if ((s.phase === "learn" || s.phase === "relearn") && s.due < endOfDay) learn++;
    else if (s.phase === "review" && effectiveDue(s, now) < endOfDay) review++;
  }
  return { newLeft: newQuota(states, now, extra), learn, review };
}

/** Nächste Karte: fällige Lernkarten > fällige Wiederholungen > neue Karten > Lernkarten vorziehen. */
export function nextCard(states: Record<string, CardState>, now: number, extra: number, skip?: string): Card | null {
  const endOfDay = startOfDay(now, 1);
  let learnDue: { c: Card; due: number } | null = null;
  let learnSoon: { c: Card; due: number } | null = null;
  let reviewDue: { c: Card; due: number } | null = null;
  let firstNew: Card | null = null;
  let reps = 0;

  for (const c of CARDS) {
    if (c.id === skip) continue;
    const s = states[c.id];
    if (s?.deleted) continue;
    reps += s?.reps ?? 0;
    if (!s || s.phase === "new") {
      firstNew ??= c;
      continue;
    }
    if (s.phase === "learn" || s.phase === "relearn") {
      if (s.due <= now) {
        if (!learnDue || s.due < learnDue.due) learnDue = { c, due: s.due };
      } else if (s.due <= now + LEARN_AHEAD) {
        if (!learnSoon || s.due < learnSoon.due) learnSoon = { c, due: s.due };
      }
    } else {
      const due = effectiveDue(s, now);
      if (due < endOfDay && (!reviewDue || due < reviewDue.due)) reviewDue = { c, due };
    }
  }
  if (learnDue) return learnDue.c;
  // Neue und Wiederholungen abwechseln, damit es nicht eintönig wird
  const newOk = firstNew && newQuota(states, now, extra) > 0;
  if (reviewDue && newOk) return reps % 2 === 0 ? reviewDue.c : firstNew!;
  if (reviewDue) return reviewDue.c;
  if (newOk) return firstNew;
  if (learnSoon) return learnSoon.c;
  return null;
}
