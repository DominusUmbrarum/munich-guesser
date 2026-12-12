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

test("Fett markierte Begriffe sind klickbar (jedes Vorkommen), lange Sätze nicht", () => {
  const re = termRegex(["market development", "penetration"]);
  const out = highlightTerms(
    "<li>Existing product: <b>penetration</b></li><li>New market: <b>market development</b>, see <b>penetration</b>.</li><li><b>This whole bold sentence is far too long to be a term</b></li><li>Text about market development.</li>",
    re,
  );
  assert.equal((out.match(/data-term="penetration"/g) ?? []).length, 2);
  assert.equal((out.match(/data-term="market development"/g) ?? []).length, 1); // im Text danach nicht noch einmal
  assert.ok(!out.includes('data-term="This whole'));
  assert.ok(!/<button[^>]*>[^<]*<button/.test(out)); // keine verschachtelten Knöpfe
});

test("Fett: Entities und Satzzeichen", () => {
  const out = highlightTerms("<b>R&amp;D:</b> and <strong>B2B</strong>", null);
  assert.match(out, /data-term="R&amp;D">R&amp;D:<\/button>/);
  assert.match(out, /<strong><button[^>]*data-term="B2B">B2B<\/button><\/strong>/);
  assert.equal(highlightTerms("<b>x</b>", null, { bold: false }), "<b>x</b>");
});
