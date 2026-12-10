import assert from "node:assert/strict";
import { test } from "node:test";
import { CARDS } from "./plan";
import { overallProgress, planLine } from "./progress";
import { QUESTIONS } from "./questions";
import { newState, type CardState } from "./srs";

const st = (o: Partial<CardState>): CardState => ({ ...newState(), ...o });

test("overallProgress: leer", () => {
  const p = overallProgress({}, {}, {}, "2026-12-07");
  assert.equal(p.pct, 0);
  assert.equal(p.cards.total, CARDS.length);
  assert.equal(p.cards.fresh, CARDS.length);
  assert.equal(p.quiz.open, QUESTIONS.length);
  assert.equal(p.answers, 0);
});

test("overallProgress: zählt Phasen, Quiz und löscht nichts doppelt", () => {
  const [a, b, c, d] = CARDS;
  const states = {
    [a.id]: st({ phase: "review", ivl: 3 }),
    [b.id]: st({ phase: "learn" }),
    [c.id]: st({ phase: "relearn" }),
    [d.id]: st({ phase: "review", deleted: true }),
  };
  const quiz = { [QUESTIONS[0].id]: { ok: 1, bad: 0, last: true, updated: 1 }, [QUESTIONS[1].id]: { ok: 0, bad: 1, last: false, updated: 1 } };
  const p = overallProgress(states, quiz, { "2026-12-07": { reviews: 5, correct: 4 }, "2026-12-08": { reviews: 0, correct: 0 } }, "2026-12-16");
  assert.deepEqual(p.cards, { total: CARDS.length - 1, fresh: CARDS.length - 1 - 3, learning: 2, solid: 1 });
  assert.deepEqual(p.quiz, { total: QUESTIONS.length, right: 1, wrong: 1, open: QUESTIONS.length - 2 });
  assert.equal(p.answers, 5);
  assert.equal(p.studyDays, 1);
  assert.equal(p.plan.seen, 3);
  assert.equal(p.plan.planned, CARDS.length - 1);
});

test("overallProgress: alles sicher = 100 %", () => {
  const states = Object.fromEntries(CARDS.map((c) => [c.id, st({ phase: "review" })]));
  const quiz = Object.fromEntries(QUESTIONS.map((q) => [q.id, { ok: 1, bad: 0, last: true, updated: 1 }]));
  assert.equal(overallProgress(states, quiz, {}, "2026-12-16").pct, 100);
});

test("planLine", () => {
  assert.deepEqual(planLine({ planned: 10, seen: 10 }), { text: "genau im Plan", tone: "ok" });
  assert.deepEqual(planLine({ planned: 10, seen: 14 }), { text: "4 Karten vor dem Plan", tone: "ok" });
  assert.deepEqual(planLine({ planned: 10, seen: 9 }), { text: "1 Karte hinter dem Plan", tone: "warn" });
});
