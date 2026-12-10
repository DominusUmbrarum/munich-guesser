import assert from "node:assert/strict";
import test from "node:test";
import { QUESTIONS, TOPICS } from "./questions";
import { topicRadar, weakestFirst } from "./radar";

const stat = (ok: number, bad: number, last: boolean) => ({ ok, bad, last, updated: 0 });

test("ohne Daten: keine Quote, alle Fragen offen", () => {
  const rows = topicRadar({});
  assert.equal(rows.length, TOPICS.length);
  assert.ok(rows.every((r) => r.rate === null && r.open === r.total && r.answered === 0));
  assert.equal(rows.reduce((a, r) => a + r.total, 0), QUESTIONS.length);
});

test("Quote und Sortierung: schwächstes Thema zuerst", () => {
  const quiz: Record<string, ReturnType<typeof stat>> = {};
  const of = (topic: string) => QUESTIONS.filter((q) => q.topic === topic).slice(0, 3);
  for (const q of of("w1")) quiz[q.id] = stat(3, 1, true); // 75 %
  for (const q of of("w2")) quiz[q.id] = stat(1, 3, false); // 25 %
  for (const q of of("w3")) quiz[q.id] = stat(1, 0, true); // zu wenig? 3 Fragen = genug, 100 %
  const sorted = weakestFirst(topicRadar(quiz));
  assert.deepEqual(sorted.slice(0, 3).map((r) => r.id), ["w2", "w1", "w3"]);
  assert.equal(sorted[0].rate, 0.25);
  assert.ok(sorted.slice(3).every((r) => r.rate === null));
});

test("weniger als 3 beantwortete Fragen: noch keine Quote", () => {
  const q = QUESTIONS.filter((x) => x.topic === "w4").slice(0, 2);
  const rows = topicRadar(Object.fromEntries(q.map((x) => [x.id, stat(0, 5, false)])));
  assert.equal(rows.find((r) => r.id === "w4")!.rate, null);
});
