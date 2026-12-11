import assert from "node:assert/strict";
import { test } from "node:test";
import { CARDS, PLAN, cardsOfDay } from "./plan";
import { counts, nextCard, unseenIn } from "./queue";
import { newState, type CardState } from "./srs";

const NOW = new Date(2026, 11, 10, 12).getTime(); // 10.12. = Plan-Tag 4
const days = PLAN.filter((p) => p.newCards > 0);
const seen = (): CardState => ({ ...newState(), phase: "review", due: NOW + 86_400_000, ivl: 3, first: NOW });

test("Start bei einem anderen Tag: neue Karten kommen aus dessen Bereich", () => {
  const day6 = days[5];
  const focus = { from: day6.from, to: day6.to };
  const c = nextCard({}, NOW, 0, undefined, focus);
  assert.equal(c?.id, CARDS[day6.from].id);
  assert.equal(counts({}, NOW, 0, focus).newLeft, day6.newCards);
});

test("Start bei einem anderen Tag: gesehene und gelöschte Karten werden übersprungen", () => {
  const day2 = days[1];
  const focus = { from: day2.from, to: day2.to };
  const states: Record<string, CardState> = {
    [CARDS[day2.from].id]: seen(),
    [CARDS[day2.from + 1].id]: { ...newState(), deleted: true },
  };
  assert.equal(nextCard(states, NOW, 0, undefined, focus)?.id, CARDS[day2.from + 2].id);
  assert.equal(unseenIn(states, focus).length, day2.newCards - 2);
});

test("Start bei einem anderen Tag: nach der letzten ungesehenen Karte des Tages ist Schluss", () => {
  const d = days[3];
  const focus = { from: d.from, to: d.to };
  const states: Record<string, CardState> = {};
  for (const c of cardsOfDay(d.day)) states[c.id] = seen();
  assert.equal(nextCard(states, NOW, 0, undefined, focus), null);
  assert.equal(counts(states, NOW, 0, focus).newLeft, 0);
});

import { DEFAULT_PLAN_CONFIG, applyPlanConfig, deckRange } from "./plan";
import { answer } from "./srs";
import { dueInfo, newQuota, nextDueText } from "./queue";

test("Wochen-Set: Lernen mit dem normalen Anki-Ablauf, nur Karten dieses Stapels", () => {
  const r = deckRange("w3")!;
  const focus = { from: r.from, to: r.to, only: true };
  assert.equal(nextCard({}, NOW, 0, undefined, focus)?.id, CARDS[r.from].id);
  assert.equal(counts({}, NOW, 0, focus).newLeft, r.to - r.from);
  // eine fällige Wiederholung aus einem anderen Stapel erscheint nicht
  const other = CARDS[0];
  const due: CardState = { ...newState(), phase: "review", due: NOW - 1000, ivl: 2, first: NOW - 3 * 86_400_000 };
  const states = { [other.id]: due };
  assert.equal(counts(states, NOW, 0, focus).review, 0);
  assert.equal(nextCard(states, NOW, 0, undefined, focus)?.id, CARDS[r.from].id);
  assert.equal(counts(states, NOW, 0).review, 1); // allgemeine Abfrage sieht sie
});

test("Wochen-Set: beantwortete Karte läuft in die allgemeine Abfrage und verschwindet aus dem Tagesziel", () => {
  const r = deckRange("w2")!;
  const id = CARDS[r.from].id;
  const first = answer(newState(), 4, NOW); // Einfach: wird sofort Wiederholung (3 T)
  const states = { [id]: first };
  assert.equal(first.phase, "review");
  assert.equal(nextCard(states, NOW, 0, id)?.id !== id, true);
  const later = first.due + 1000;
  assert.equal(nextCard(states, later, 0, undefined, undefined)?.id !== undefined, true);
  assert.equal(counts(states, first.due + 1000, 0).review >= 1, true);
  // Tagesziel zählt die vorgezogene Karte als eingeführt
  assert.equal(newQuota({}, NOW, 0) - newQuota(states, NOW, 0), 1);
});

test("Fälligkeitsanzeige: nächste Wiederholung und Karten morgen", () => {
  const id = CARDS[0].id;
  const s = answer(newState(), 4, NOW);
  const info = dueInfo({ [id]: s }, [id], NOW);
  assert.equal(info.due, 0);
  assert.ok(info.nextAt && info.nextAt > NOW);
  assert.match(nextDueText(info, NOW) ?? "", /^Nächste Wiederholung: /);
  assert.equal(nextDueText({ due: 0, nextAt: null, tomorrow: 0 }, NOW), null);
});

test("Spät dran (keine Plan-Tage mit neuen Karten mehr): Rest wird bis zur Klausur verteilt, nicht alles auf einmal", () => {
  try {
    applyPlanConfig({ ...DEFAULT_PLAN_CONFIG, examDay: "2026-12-16" }, "2026-12-14");
    const d14 = new Date(2026, 11, 14, 9).getTime(); // E-2, Plan-Tage mit neuen Karten sind vorbei
    assert.equal(newQuota({}, d14, 0), Math.ceil(CARDS.length / 2));
    const d16 = new Date(2026, 11, 16, 9).getTime();
    assert.equal(newQuota({}, d16, 0), CARDS.length);
  } finally {
    applyPlanConfig(DEFAULT_PLAN_CONFIG);
  }
});

test("Planänderung lässt den Lernstand unangetastet", () => {
  const states: Record<string, CardState> = { [CARDS[3].id]: answer(newState(), 3, NOW) };
  const snapshot = JSON.stringify(states);
  try {
    applyPlanConfig({ ...DEFAULT_PLAN_CONFIG, mode: "weekly", examDay: "2026-12-22" }, "2026-12-09");
    applyPlanConfig({ ...DEFAULT_PLAN_CONFIG, examDay: "2026-12-12" });
  } finally {
    applyPlanConfig(DEFAULT_PLAN_CONFIG);
  }
  assert.equal(JSON.stringify(states), snapshot);
});
