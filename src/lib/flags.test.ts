import test from "node:test";
import assert from "node:assert/strict";
import { activeFlag, clearFlag, flagGroups, pickFlag, type Flag } from "./flags";

test("Kategorie wählen bringt deren Farbe mit, eigene Farbe bleibt", () => {
  const a = pickFlag(null, { cat: "unclear" }, 1);
  assert.deepEqual([a.cat, a.color], ["unclear", "red"]);
  const b = pickFlag(a, { cat: "important" }, 2);
  assert.deepEqual([b.cat, b.color], ["important", "yellow"]);
  const c = pickFlag(b, { color: "green" }, 3);
  assert.deepEqual([c.cat, c.color], ["important", "green"]);
  const d = pickFlag(c, { cat: "ask" }, 4);
  assert.deepEqual([d.cat, d.color], ["ask", "green"]);
});

test("Nur Farbe wählen ohne Markierung: Nochmal ansehen", () => {
  const f = pickFlag(null, { color: "blue" }, 1);
  assert.deepEqual([f.cat, f.color], ["review", "blue"]);
});

test("Entfernt und kaputt zählt nicht", () => {
  const f = pickFlag(null, { cat: "error" }, 1);
  assert.equal(activeFlag(clearFlag(f, 2)), null);
  assert.equal(activeFlag({ cat: "nope", color: "red", updated: 1 } as unknown as Flag), null);
  // nach dem Entfernen beginnt eine neue Markierung wieder mit der Farbe der Kategorie
  assert.equal(pickFlag(clearFlag({ cat: "error", color: "grey", updated: 1 }, 2), { cat: "review" }, 3).color, "orange");
});

test("Gruppen nach Art, Kategorie und Farbe", () => {
  const flags: Record<string, Flag> = {
    "c:1": { cat: "important", color: "yellow", updated: 1 },
    "c:2": { cat: "review", color: "orange", updated: 1 },
    "c:3": { cat: "important", color: "yellow", updated: 1 },
    "c:4": { cat: "review", color: "orange", updated: 1, cleared: true },
    "c:5": { cat: "review", color: "red", updated: 1 },
    "q:9": { cat: "review", color: "orange", updated: 1 },
  };
  const g = flagGroups(flags, "c", (id) => id === "5");
  assert.deepEqual(
    g.map((x) => [x.cat, x.color, x.ids.join()]),
    [
      ["review", "orange", "2"],
      ["important", "yellow", "1,3"],
    ],
  );
  assert.equal(flagGroups(flags, "q")[0].ids[0], "9");
});
