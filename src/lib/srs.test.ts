import assert from "node:assert/strict";
import test from "node:test";
import { MIN, answer, daysUntilExam, effectiveDue, lastRating, maxInterval, newState, previewLabel, startOfDay } from "./srs";
import { CARDS, PLAN, plannedNewUntil } from "./plan";

const at = (s: string) => new Date(s).getTime();

test("neue Karte: Gut, Gut → morgen fällig", () => {
  const now = at("2026-12-04T15:00:00");
  let s = answer(newState(), 3, now);
  assert.equal(s.phase, "learn");
  assert.equal(s.due - now, 10 * 60_000);
  s = answer(s, 3, now + 10 * 60_000);
  assert.equal(s.phase, "review");
  assert.equal(s.ivl, 1);
  assert.equal(s.due, startOfDay(now, 1) + 4 * 3600_000);
});

test("Nochmal setzt zurück, Einfach überspringt", () => {
  const now = at("2026-12-04T15:00:00");
  assert.equal(answer(newState(), 1, now).due - now, 60_000);
  const e = answer(newState(), 4, now);
  assert.equal(e.phase, "review");
  assert.equal(e.ivl, 3);
});

test("answer merkt sich die letzte Bewertung", () => {
  const now = at("2026-12-08T10:00:00");
  assert.equal(answer(newState(), 2, now).last, 2);
  assert.equal(answer(answer(newState(), 2, now), 3, now).last, 3);
});

test("Intervalle vor der Klausur gedeckelt", () => {
  const now = at("2026-12-10T10:00:00");
  assert.equal(daysUntilExam(now), 6);
  assert.equal(maxInterval(now), 3);
  const s = { ...newState(), phase: "review" as const, ivl: 10, ease: 2.5 };
  assert.equal(answer(s, 4, now).ivl, 3);
  assert.equal(previewLabel(s, 3, now), "3 T");
});

test("Vergessen in der Wiederholung → Relearn, Leichtigkeit sinkt", () => {
  const now = at("2026-12-08T10:00:00");
  const s = answer({ ...newState(), phase: "review", ivl: 2, ease: 2.5 }, 1, now);
  assert.equal(s.phase, "relearn");
  assert.equal(s.lapses, 1);
  assert.equal(s.ease, 2.3);
});

test("Plan deckt alle Karten ab", () => {
  assert.equal(PLAN.reduce((n, p) => n + p.newCards, 0), CARDS.length);
  assert.equal(plannedNewUntil("2026-12-13"), CARDS.length);
  assert.equal(plannedNewUntil("2026-12-07"), Math.round(CARDS.length / 7));
  for (const p of PLAN) assert.ok(p.title.length > 0);
});

test("Rückstand wird verteilt statt auf einmal", async () => {
  const { newQuota } = await import("./queue");
  // Nichts gelernt, 9.12.: 5 Plan-Tage übrig → Karten/5 statt dem ganzen Rückstand
  assert.equal(newQuota({}, at("2026-12-09T10:00:00"), 0), Math.ceil(CARDS.length / 5));
  assert.equal(newQuota({}, at("2026-12-07T10:00:00"), 0), Math.round(CARDS.length / 7));
  assert.equal(newQuota({}, at("2026-12-07T10:00:00"), 10), Math.round(CARDS.length / 7) + 10);
  assert.equal(newQuota({}, at("2026-12-15T10:00:00"), 0), CARDS.length);
});

test("zu weit geplante Wiederholungen werden vor die Klausur gezogen", () => {
  const now = at("2026-12-07T10:00:00"); // 9 Tage bis zur Klausur → max. 4 Tage
  const s = { ...newState(), phase: "review" as const, ivl: 16, due: startOfDay(now, 16) + 4 * 3600_000 };
  assert.equal(effectiveDue(s, now), startOfDay(now, 4) + 4 * 3600_000);
  const near = { ...s, due: startOfDay(now, 2) + 4 * 3600_000 };
  assert.equal(effectiveDue(near, now), near.due);
});

test("lastRating: gespeicherte Bewertung zählt, sonst Schätzung aus dem Stand", () => {
  const t = 1_000_000_000_000;
  const base = { ...newState(), reps: 3, updated: t };
  assert.equal(lastRating({ ...base, phase: "review", ivl: 3, ease: 2.5, last: 4 }), 4);
  assert.equal(lastRating(newState()), null);
  assert.equal(lastRating({ ...base, phase: "relearn" }), 1);
  assert.equal(lastRating({ ...base, phase: "learn", step: 0, due: t + MIN }), 1);
  assert.equal(lastRating({ ...base, phase: "learn", step: 0, due: t + 5.5 * MIN }), 2);
  assert.equal(lastRating({ ...base, phase: "learn", step: 1, due: t + 10 * MIN }), 3);
  assert.equal(lastRating({ ...base, phase: "review", ivl: 3, ease: 2.65 }), 4);
  assert.equal(lastRating({ ...base, phase: "review", ivl: 3, ease: 2.35 }), 2);
  assert.equal(lastRating({ ...base, phase: "review", ivl: 1, ease: 2.5 }), 3);
});
