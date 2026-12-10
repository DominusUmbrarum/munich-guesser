import assert from "node:assert/strict";
import { test } from "node:test";
import { CARDS, PLAN, dayOfCard } from "./plan";

test("jede Karte gehört genau zu einem Lerntag mit Farbe", () => {
  for (const c of CARDS) {
    const d = dayOfCard(c.id);
    assert.ok(d, c.id);
    assert.ok(d.newCards > 0 && d.color.startsWith("#"));
  }
});

test("Tagesbereiche schließen lückenlos aneinander an", () => {
  const days = PLAN.filter((p) => p.newCards > 0);
  assert.equal(days[0].from, 0);
  for (let i = 1; i < days.length; i++) assert.equal(days[i].from, days[i - 1].to);
  assert.equal(days[days.length - 1].to, CARDS.length);
  assert.equal(new Set(days.map((d) => d.color)).size, days.length);
});
