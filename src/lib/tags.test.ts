import test from "node:test";
import assert from "node:assert/strict";
import { cardTags, isWeak } from "./tags";
import { newState, type CardState } from "./srs";

const st = (o: Partial<CardState>): CardState => ({ ...newState(), phase: "review", reps: 3, ivl: 3, ...o });
const card = (exam: string) => ({ id: "x", deck: "w1", front: "", back: "", exam, topic: "t" });

test("Einzelner Patzer oder leicht gesunkene Leichtigkeit ist nicht schwach", () => {
  assert.equal(isWeak(st({ lapses: 1, ease: 2.3, last: 3 })), false);
  assert.equal(isWeak(st({ ease: 2.35, last: 2 })), false);
  assert.equal(isWeak(st({ phase: "learn", lapses: 0 })), false);
  assert.equal(isWeak(null), false);
});

test("Wiederholtes Scheitern ist schwach", () => {
  assert.equal(isWeak(st({ lapses: 2 })), true);
  assert.equal(isWeak(st({ ease: 2.05 })), true);
  assert.equal(isWeak(st({ lapses: 1, last: 2 })), true);
  assert.equal(isWeak(st({ lapses: 1, phase: "relearn" })), true);
});

test("Tag „Schwache Karte“ nur mit Klausurbezug", () => {
  const weak = st({ lapses: 3 });
  assert.deepEqual(cardTags(card(""), weak).map((t) => t.key), []);
  assert.deepEqual(cardTags(card("WS23"), weak).map((t) => t.key), ["exam", "weak"]);
  assert.deepEqual(cardTags(card("WS23"), st({ lapses: 0 })).map((t) => t.key), ["exam"]);
});
