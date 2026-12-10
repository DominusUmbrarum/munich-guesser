import assert from "node:assert/strict";
import { test } from "node:test";
import { dayBars, gaps, plain, questionRows, setRows, topicRows } from "./charts";
import { CARDS, PLAN } from "./plan";
import { QUESTIONS } from "./questions";
import { newState, type CardState } from "./srs";
import { TOPICS, topicOfCard, weekWeight } from "./topics";

const st = (o: Partial<CardState>): CardState => ({ ...newState(), ...o });

test("Themen-Tabelle: Summen stimmen", () => {
  assert.equal(TOPICS.length, 21);
  assert.equal(TOPICS.reduce((n, t) => n + t.exam, 0), 134);
  assert.equal(TOPICS.reduce((n, t) => n + t.practice, 0), 85);
  assert.equal(weekWeight(1).exam, 18);
  assert.equal(weekWeight(2).exam, 27);
});

test("jede Karte gehört zu genau einem Klausurthema", () => {
  const missing = CARDS.filter((c) => !topicOfCard(c));
  assert.deepEqual(missing.map((c) => c.topic), []);
  assert.equal(topicRows({}).reduce((n, r) => n + r.dots.length, 0), CARDS.length);
  assert.equal(setRows({}).reduce((n, r) => n + r.dots.length, 0), CARDS.length);
});

test("jede Prüfungsfrage ist genau ein Punkt", () => {
  assert.equal(questionRows({}).reduce((n, r) => n + r.dots.length, 0), QUESTIONS.length);
});

test("Status der Punkte, gelöschte Karten fehlen", () => {
  const [a, b, c] = CARDS;
  const rows = setRows({ [a.id]: st({ phase: "review" }), [b.id]: st({ phase: "learn" }), [c.id]: st({ deleted: true }) });
  const w1 = rows.find((r) => r.key === "w1")!;
  assert.equal(w1.done, 1);
  assert.equal(w1.started, 2);
  assert.equal(w1.dots.length, CARDS.filter((x) => x.deck === "w1").length - 1);
  const q = questionRows({ [QUESTIONS[0].id]: { ok: 1, bad: 0, last: true, updated: 1 } });
  assert.equal(q.flatMap((r) => r.dots).find((d) => d.key === QUESTIONS[0].id)!.status, "right");
});

test("Lücken: nicht angefangene Sets und dünne, wichtige Themen", () => {
  const g = gaps({});
  assert.equal(g.filter((x) => x.tone === "missing").length, 13);
  assert.ok(g.some((x) => x.tone === "thin" && x.title === "Business Model Canvas"));
  const all = Object.fromEntries(CARDS.map((c) => [c.id, st({ phase: "review" })]));
  assert.equal(gaps(all).length, 0);
});

test("Tage: ein Balken je Plantag, Neu-Zähler", () => {
  const first = new Date(2026, 11, 7, 10).getTime();
  const bars = dayBars({ "2026-12-07": { reviews: 10, correct: 7 } }, { [CARDS[0].id]: st({ phase: "learn", first }) }, "2026-12-08");
  assert.equal(bars.length, PLAN.length);
  assert.deepEqual([bars[0].correct, bars[0].wrong, bars[0].newDone], [7, 3, 1]);
  assert.equal(bars[1].today, true);
  assert.equal(bars[2].future, true);
});

test("plain: HTML und Entities", () => {
  assert.equal(plain("<b>What&#x27;s</b> up &amp; down"), "What's up & down");
  assert.equal(plain("x".repeat(200), 10).length, 10);
});
