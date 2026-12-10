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
