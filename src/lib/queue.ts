import { CARDS, newDaysFrom, plannedNewUntil, type Card } from "./plan";
import { dayKey, effectiveDue, newState, startOfDay, type CardState } from "./srs";

export { newState };

const LEARN_AHEAD = 20 * 60_000; // wie Anki: Lernkarten bis 20 Min im Voraus zeigen, wenn sonst nichts da ist

export type Counts = { newLeft: number; learn: number; review: number };

/** Kartenbereich (Index in CARDS) eines Plan-Tages: dort starten statt beim heutigen Tagesziel. */
export type Focus = { from: number; to: number };

/** Noch ungesehene (und nicht gelöschte) Karten im Bereich, in Lernreihenfolge. */
export function unseenIn(states: Record<string, CardState>, focus: Focus): Card[] {
  return CARDS.slice(focus.from, focus.to).filter((c) => !states[c.id]?.deleted && (!states[c.id] || states[c.id].phase === "new"));
}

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

export function counts(states: Record<string, CardState>, now: number, extra: number, focus?: Focus): Counts {
  const endOfDay = startOfDay(now, 1);
  let learn = 0;
  let review = 0;
  for (const c of CARDS) {
    const s = states[c.id];
    if (!s || s.deleted || s.phase === "new") continue;
    if ((s.phase === "learn" || s.phase === "relearn") && s.due < endOfDay) learn++;
    else if (s.phase === "review" && effectiveDue(s, now) < endOfDay) review++;
  }
  return { newLeft: focus ? unseenIn(states, focus).length : newQuota(states, now, extra), learn, review };
}

/**
 * Nächste Karte: fällige Lernkarten > fällige Wiederholungen > neue Karten > Lernkarten vorziehen.
 * Mit `focus` (Start bei einem anderen Plan-Tag) kommen die neuen Karten aus dem Bereich dieses Tages,
 * unabhängig vom heutigen Tagesziel.
 */
export function nextCard(states: Record<string, CardState>, now: number, extra: number, skip?: string, focus?: Focus): Card | null {
  const endOfDay = startOfDay(now, 1);
  let learnDue: { c: Card; due: number } | null = null;
  let learnSoon: { c: Card; due: number } | null = null;
  let reviewDue: { c: Card; due: number } | null = null;
  let firstNew: Card | null = null;
  let reps = 0;

  for (const [i, c] of CARDS.entries()) {
    if (c.id === skip) continue;
    const s = states[c.id];
    if (s?.deleted) continue;
    reps += s?.reps ?? 0;
    if (!s || s.phase === "new") {
      if (!focus || (i >= focus.from && i < focus.to)) firstNew ??= c;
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
  const newOk = firstNew && (focus || newQuota(states, now, extra) > 0);
  if (reviewDue && newOk) return reps % 2 === 0 ? reviewDue.c : firstNew!;
  if (reviewDue) return reviewDue.c;
  if (newOk) return firstNew;
  if (learnSoon) return learnSoon.c;
  return null;
}
