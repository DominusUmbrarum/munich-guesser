import assert from "node:assert/strict";
import test from "node:test";
import { highlightTerms, termRegex } from "./highlight";

test("Glossar: ganze Wörter, Groß-/Kleinschreibung egal, längster Begriff zuerst, nur erstes Vorkommen", () => {
  const re = termRegex(["loss", "affordable loss", "vesting", "Ansoff matrix"]);
  const out = highlightTerms("The <b>Affordable Loss</b> principle; affordable loss again. Investing is not vesting. ansoff  matrix!", re);
  assert.match(out, /<b><button type="button" class="gl-term" data-ai data-term="Affordable Loss">Affordable Loss<\/button><\/b>/);
  assert.equal((out.match(/data-term="affordable loss"/gi) ?? []).length, 1);
  assert.ok(!out.includes('data-term="loss"'));
  assert.ok(out.includes("Investing is not <button")); // „Investing“ enthält „vesting“, ist aber kein ganzes Wort
  assert.match(out, /data-term="ansoff matrix">ansoff  matrix<\/button>!/);
});

test("Glossar: Tags und Attribute bleiben unangetastet", () => {
  const re = termRegex(["class"]);
  assert.equal(highlightTerms('<span class="x">y</span>', re), '<span class="x">y</span>');
  assert.equal(highlightTerms("abc", null), "abc");
});
