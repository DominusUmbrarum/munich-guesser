import assert from "node:assert/strict";
import { test } from "node:test";
import { bounds, emptyDoc, eraseAction, makePoint, parseSaved, perform, redo, strokeHit, undo, type Stroke } from "./model";

const stroke = (id: string, pts: [number, number][], size = 4): Stroke => ({
  id,
  start: 1_700_000_000_000,
  color: "#1C1C1E",
  size,
  input: "pen",
  points: pts.map(([x, y], i) => makePoint(x, y, 0.5, i * 4)),
});

test("Punkte werden kompakt gerundet und begrenzt", () => {
  assert.deepEqual(makePoint(1.23456, 7.891, 1.4, 3.14159), [1.23, 7.89, 1, 3.1]);
  assert.deepEqual(makePoint(0, 0, -1, -5), [0, 0, 0, 0]);
});

test("Rückgängig und Wiederholen für Zeichnen", () => {
  let d = emptyDoc();
  d = perform(d, { type: "add", stroke: stroke("a", [[0, 0]]) });
  d = perform(d, { type: "add", stroke: stroke("b", [[5, 5]]) });
  assert.deepEqual(d.strokes.map((s) => s.id), ["a", "b"]);
  d = undo(d);
  assert.deepEqual(d.strokes.map((s) => s.id), ["a"]);
  d = redo(d);
  assert.deepEqual(d.strokes.map((s) => s.id), ["a", "b"]);
  d = undo(undo(d));
  assert.equal(d.strokes.length, 0);
  assert.equal(undo(d), d); // nichts mehr rückgängig zu machen
});

test("Neuer Strich nach Rückgängig leert Wiederholen", () => {
  let d = perform(emptyDoc(), { type: "add", stroke: stroke("a", [[0, 0]]) });
  d = undo(d);
  d = perform(d, { type: "add", stroke: stroke("b", [[0, 0]]) });
  assert.equal(d.redo.length, 0);
  assert.equal(redo(d), d);
});

test("Radieren stellt beim Rückgängigmachen die alte Reihenfolge wieder her", () => {
  let d = emptyDoc(["a", "b", "c", "d"].map((id) => stroke(id, [[0, 0]])));
  d = perform(d, eraseAction(d.strokes, new Set(["b", "d"])));
  assert.deepEqual(d.strokes.map((s) => s.id), ["a", "c"]);
  d = undo(d);
  assert.deepEqual(d.strokes.map((s) => s.id), ["a", "b", "c", "d"]);
  d = redo(d);
  assert.deepEqual(d.strokes.map((s) => s.id), ["a", "c"]);
});

test("Leeres Radieren und Löschen einer leeren Seite landen nicht im Verlauf", () => {
  const d = emptyDoc([stroke("a", [[0, 0]])]);
  assert.equal(perform(d, eraseAction(d.strokes, new Set())), d);
  const empty = emptyDoc();
  assert.equal(perform(empty, { type: "clear", strokes: [] }), empty);
});

test("Alles löschen ist rückgängig zu machen", () => {
  let d = emptyDoc(["a", "b"].map((id) => stroke(id, [[0, 0]])));
  d = perform(d, { type: "clear", strokes: d.strokes });
  assert.equal(d.strokes.length, 0);
  d = undo(d);
  assert.deepEqual(d.strokes.map((s) => s.id), ["a", "b"]);
});

test("Radierer trifft Striche in der Nähe, aber nicht weit weg", () => {
  const s = stroke("a", [[0, 0], [100, 0]], 4);
  const b = bounds(s.points);
  assert.equal(strokeHit(s, b, 50, 5, 50, 5, 6), true); // direkt drüber
  assert.equal(strokeHit(s, b, 50, 30, 50, 30, 6), false); // zu weit weg
  assert.equal(strokeHit(s, b, 50, -40, 50, 40, 2), true); // schnelle Bewegung quer durch den Strich
  assert.equal(strokeHit(s, b, 300, 0, 300, 0, 6), false); // außerhalb der Box
});

test("Radierer trifft auch einen einzelnen Punkt", () => {
  const s = stroke("dot", [[10, 10]], 4);
  assert.equal(strokeHit(s, bounds(s.points), 12, 12, 12, 12, 4), true);
});

test("Gespeicherter Stand wird gelesen, Kaputtes verworfen", () => {
  assert.equal(parseSaved(null), null);
  assert.equal(parseSaved("{kaputt"), null);
  assert.equal(parseSaved(JSON.stringify({ version: 2, strokes: [] })), null);
  const good = stroke("a", [[1, 2], [3, 4]]);
  const raw = JSON.stringify({
    version: 1,
    savedAt: 5,
    canvas: { width: 800, height: 600, dpr: 2 },
    background: "grid",
    color: "#1F57D6",
    size: 9,
    strokes: [good, { id: "x" }, { ...good, id: "b", points: [["a"]] }],
  });
  const s = parseSaved(raw)!;
  assert.equal(s.background, "grid");
  assert.equal(s.color, "#1F57D6");
  assert.equal(s.size, 9);
  assert.deepEqual(s.strokes.map((x) => x.id), ["a"]);
  assert.deepEqual(s.strokes[0].points, good.points);
});

test("Unbekannte Einstellungen fallen auf Standardwerte zurück", () => {
  const s = parseSaved(JSON.stringify({ version: 1, strokes: [], background: "x", color: "pink", size: 77 }))!;
  assert.equal(s.background, "blank");
  assert.equal(s.color, "#1C1C1E");
  assert.equal(s.size, 5);
});
