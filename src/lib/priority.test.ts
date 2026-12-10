import assert from "node:assert/strict";
import { test } from "node:test";
import { CARDS } from "./plan";
import { isExamRelevant, isHard, laneOf, sectionOf } from "./priority";
import { counts, nextCard } from "./queue";
import { answer, newState, type CardState } from "./srs";

const NOW = new Date(2026, 11, 11, 12).getTime();
const due = (over: Partial<CardState> = {}): CardState => ({ ...newState(), phase: "review", due: NOW - 1000, ivl: 3, ease: 2.5, reps: 3, last: 3, first: NOW - 3 * 86_400_000, ...over });

const plain = CARDS.find((c) => !isExamRelevant(c) && !isHard(c))!;
const exam = CARDS.find((c) => isExamRelevant(c) && !isHard(c))!;
const hard = CARDS.find((c) => !isExamRelevant(c) && isHard(c))!;

test("Bereiche: Wackelkandidat > Klausur-Hit > Knackpunkt > Routine", () => {
  assert.equal(laneOf(plain, due()), "rest");
  assert.equal(laneOf(exam, due()), "exam");
  assert.equal(laneOf(hard, due()), "hard");
  assert.equal(laneOf(plain, due({ lapses: 1 })), "weak");
  assert.equal(laneOf(exam, due({ last: 1 })), "weak");
  assert.equal(sectionOf(plain, newState()), "new");
});

test("Wiederholung nach Wichtigkeit, Neue erst danach (nicht gemischt)", () => {
  const states: Record<string, CardState> = {
    [plain.id]: due({ due: NOW - 5000 }), // am längsten überfällig, aber unwichtig
    [hard.id]: due(),
    [exam.id]: due(),
  };
  const order: string[] = [];
  const st = { ...states };
  for (let i = 0; i < 3; i++) {
    const c = nextCard(st, NOW, 0)!;
    order.push(c.id);
    st[c.id] = answer(st[c.id], 3, NOW); // Gut: nicht mehr heute fällig
  }
  assert.deepEqual(order, [exam.id, hard.id, plain.id]);
  const weak = { ...states, [plain.id]: due({ lapses: 2 }) };
  assert.equal(nextCard(weak, NOW, 0)?.id, plain.id); // schwach schlägt Klausur
  // solange Wiederholungen fällig sind, kommt keine neue Karte
  assert.equal(counts(states, NOW, 0).lanes.exam, 1);
  const first = nextCard(states, NOW, 0)!;
  assert.ok(states[first.id]);
});
