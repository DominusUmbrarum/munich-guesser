import { CARDS, newDaysFrom, plannedNewUntil, type Card } from "./plan";
import { laneOf, rankLess, reviewRank, type Lane } from "./priority";
import { DAY, dayKey, daysUntilExam, effectiveDue, newState, startOfDay, type CardState } from "./srs";

export { newState };

const LEARN_AHEAD = 20 * 60_000; // wie Anki: Lernkarten bis 20 Min im Voraus zeigen, wenn sonst nichts da ist

export type Counts = { newLeft: number; learn: number; review: number; lanes: Record<Lane, number> };

/**
 * Kartenbereich (Index in CARDS): dort starten statt beim heutigen Tagesziel.
 * Mit `only` (Wochen-Set) gehören auch Lern- und Wiederholungskarten nur aus diesem Bereich dazu, wie bei einem Anki-Stapel.
 */
export type Focus = { from: number; to: number; only?: boolean };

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
  // Sind keine Plan-Tage mit neuen Karten mehr übrig (spät dran), den Rest bis zum Prüfungstag verteilen statt alles auf einmal
  const daysLeft = newDaysFrom(today) || Math.max(1, daysUntilExam(now));
  const spread = beforeToday + Math.ceil((CARDS.length - beforeToday) / daysLeft);
  const target = Math.min(CARDS.length, Math.min(plannedNewUntil(today), spread) + extra);
  return Math.max(0, target - introduced);
}

export function counts(states: Record<string, CardState>, now: number, extra: number, focus?: Focus): Counts {
  const endOfDay = startOfDay(now, 1);
  let learn = 0;
  let review = 0;
  const lanes: Record<Lane, number> = { weak: 0, exam: 0, hard: 0, rest: 0 };
  for (const [i, c] of CARDS.entries()) {
    if (focus?.only && (i < focus.from || i >= focus.to)) continue;
    const s = states[c.id];
    if (!s || s.deleted || s.phase === "new") continue;
    if ((s.phase === "learn" || s.phase === "relearn") && s.due < endOfDay) learn++;
    else if (s.phase === "review" && effectiveDue(s, now) < endOfDay) {
      review++;
      lanes[laneOf(c, s)]++;
    }
  }
  return { newLeft: focus ? unseenIn(states, focus).length : newQuota(states, now, extra), learn, review, lanes };
}

/**
 * Nächste Karte: fällige Lernkarten > fällige Wiederholungen (Wackelkandidaten > Klausur-Hits > Knackpunkte > Routine) > neue Karten > Lernkarten vorziehen.
 * Mit `focus` (Start bei einem anderen Plan-Tag) kommen die neuen Karten aus dem Bereich dieses Tages,
 * unabhängig vom heutigen Tagesziel.
 */
export function nextCard(states: Record<string, CardState>, now: number, extra: number, skip?: string, focus?: Focus): Card | null {
  const endOfDay = startOfDay(now, 1);
  let learnDue: { c: Card; due: number } | null = null;
  let learnSoon: { c: Card; due: number } | null = null;
  let reviewDue: { c: Card; rank: [number, number, number] } | null = null;
  let firstNew: Card | null = null;

  for (const [i, c] of CARDS.entries()) {
    if (c.id === skip) continue;
    const s = states[c.id];
    if (s?.deleted) continue;
    if (focus?.only && (i < focus.from || i >= focus.to)) continue;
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
      if (due < endOfDay) {
        const rank = reviewRank(c, s, due);
        if (!reviewDue || rankLess(rank, reviewDue.rank)) reviewDue = { c, rank };
      }
    }
  }
  if (learnDue) return learnDue.c;
  // Erst alle fälligen Wiederholungen (nach Wichtigkeit), danach die neuen Karten: nicht gemischt
  const newOk = firstNew && (focus || newQuota(states, now, extra) > 0);
  if (reviewDue) return reviewDue.c;
  if (newOk) return firstNew;
  if (learnSoon) return learnSoon.c;
  return null;
}

export type DueInfo = { due: number; nextAt: number | null; tomorrow: number };

/** Fälligkeit einer Kartengruppe: wie viele heute noch dran sind und wann die nächste Karte kommt (für „nächste Wiederholung“). */
export function dueInfo(states: Record<string, CardState>, ids: string[], now: number): DueInfo {
  const endOfDay = startOfDay(now, 1);
  let due = 0;
  let tomorrow = 0;
  let nextAt: number | null = null;
  for (const id of ids) {
    const s = states[id];
    if (!s || s.deleted || s.phase === "new") continue;
    const at = s.phase === "review" ? effectiveDue(s, now) : s.due;
    if (at < endOfDay) due++;
    else if (at < endOfDay + DAY) tomorrow++;
    if (at > now && (nextAt === null || at < nextAt)) nextAt = at;
  }
  return { due, nextAt, tomorrow };
}

/** „heute 18:40“, „morgen“, „Do. 17.12.“ */
export function dueLabel(at: number, now: number): string {
  const day = Math.floor((startOfDay(at) - startOfDay(now)) / DAY + 0.5);
  if (day <= 0) return at <= now ? "jetzt" : `heute ${new Date(at).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" })}`;
  if (day === 1) return "morgen";
  return new Date(at).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" });
}

/** „Nächste Wiederholung: heute 18:40 · morgen 12 Karten fällig“ (null, wenn nichts mehr ansteht). */
export function nextDueText(info: DueInfo, now: number): string | null {
  if (info.nextAt == null) return null;
  const when = dueLabel(info.nextAt, now);
  const n = info.tomorrow;
  const cards = `${n} ${n === 1 ? "Karte" : "Karten"}`;
  if (when === "morgen") return `Nächste Wiederholung: morgen${n > 0 ? ` (${cards})` : ""}`;
  return `Nächste Wiederholung: ${when}${n > 0 ? ` · morgen ${cards} fällig` : ""}`;
}
