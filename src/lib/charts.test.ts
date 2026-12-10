import assert from "node:assert/strict";
import { test } from "node:test";
import { cardScore, dayBars, gaps, plain, questionRows, setRows, topicRows } from "./charts";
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

test("Karten-Punkte: Farbe = zuletzt gegebene Bewertung", () => {
  const ids = CARDS.slice(0, 6).map((c) => c.id);
  const states = {
    [ids[0]]: st({ phase: "learn", last: 1 }),
    [ids[1]]: st({ phase: "review", last: 2 }),
    [ids[2]]: st({ phase: "review", last: 3 }),
    [ids[3]]: st({ phase: "review", last: 4 }),
    [ids[4]]: st({ phase: "review" }), // alter Stand ohne gemerkte Bewertung
  };
  const dots = new Map(setRows(states).flatMap((r) => r.dots).map((d) => [d.key, d]));
  assert.deepEqual(ids.map((i) => dots.get(i)!.status), ["again", "hard", "good", "easy", "seen", "fresh"]);
  assert.equal(dots.get(ids[0])!.solid, false);
  assert.equal(dots.get(ids[1])!.solid, true);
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

test("cardScore: neu = ungeübt, Lernen unten, Wiederholen steigt, Vergessen senkt", () => {
  assert.equal(cardScore(undefined), null);
  assert.equal(cardScore(st({})), null);
  const learn = cardScore(st({ phase: "learn" }))!;
  const young = cardScore(st({ phase: "review", ease: 2.5, reps: 1 }))!;
  const old = cardScore(st({ phase: "review", ease: 2.8, reps: 6 }))!;
  const lapsed = cardScore(st({ phase: "review", ease: 2.8, reps: 6, lapses: 3 }))!;
  assert.ok(learn < young && young < old && lapsed < old);
  assert.ok([learn, young, old, lapsed].every((v) => v >= 0 && v <= 1));
});

test("Fragen-Punkte: Höhe = Trefferquote", () => {
  const q = QUESTIONS[0].id;
  const dot = questionRows({ [q]: { ok: 3, bad: 1, last: false, updated: 1 } }).flatMap((r) => r.dots).find((d) => d.key === q)!;
  assert.equal(dot.y, 0.75);
  assert.equal(dot.status, "wrong");
  assert.equal(questionRows({}).flatMap((r) => r.dots)[0].y, null);
});
