import assert from "node:assert/strict";
import test from "node:test";
import { QUESTIONS, TOPICS, buildQuiz, matching, type QuizConfig } from "./questions";

const base: QuizConfig = { mode: "random", kind: "both", topics: [], focus: "all", count: 0 };

test("alle Fragen sind gültig", () => {
  assert.equal(QUESTIONS.length, 676);
  for (const q of QUESTIONS) {
    assert.ok(q.opts.length >= 3 && q.ans < q.opts.length, q.id);
    assert.ok(TOPICS.some((t) => t.id === q.topic), q.id);
  }
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
});

test("Fragenart filtert", () => {
  assert.equal(matching({ ...base, kind: "exam" }, {}).length, 146);
  assert.equal(matching({ ...base, kind: "practice" }, {}).length, 390);
  assert.equal(matching({ ...base, kind: "alt" }, {}).length, 75);
  assert.equal(matching({ ...base, kind: "feeb" }, {}).length, 65);
  assert.equal(matching(base, {}).length, 676);
});

test("Themen-Modus filtert nach Woche", () => {
  const w2 = matching({ ...base, mode: "topic", topics: ["w2"] }, {});
  assert.ok(w2.every((q) => q.topic === "w2"));
  assert.equal(w2.length, 85);
  assert.equal(matching({ ...base, mode: "topic", topics: ["w2"], kind: "exam" }, {}).length, 38);
  assert.equal(matching({ ...base, mode: "topic", topics: [] }, {}).length, 0);
});

test("Zufall ignoriert Themen, Anzahl wird begrenzt, keine Duplikate", () => {
  const r = buildQuiz({ ...base, topics: ["w1"], count: 20 }, {});
  assert.equal(r.length, 20);
  assert.equal(new Set(r.map((q) => q.id)).size, 20);
  assert.ok(new Set(r.map((q) => q.topic)).size > 1);
});

test("Alle mischt die Fragenarten gleichmäßig", () => {
  const r = buildQuiz({ ...base, count: 20 }, {});
  for (const k of ["exam", "practice", "alt", "feeb"]) assert.equal(r.filter((q) => q.kind === k).length, 5);
  assert.equal(buildQuiz({ ...base, kind: "exam", count: 0 }, {}).length, 146);
});

test("Ungelöste: zuletzt richtig beantwortete fallen raus", () => {
  const some = QUESTIONS.slice(0, 5);
  const stats = Object.fromEntries(some.map((q, i) => [q.id, { ok: 1, bad: 0, last: i < 3, updated: 1 }]));
  assert.equal(matching({ ...base, focus: "open" }, stats).length, 676 - 3);
});
