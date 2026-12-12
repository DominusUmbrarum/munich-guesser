import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import cheatsheets from "./cheatsheets.json";
import { INPUT_TOKEN_WARN, MAX_TOKENS, MODEL_DETAIL, MODEL_RUNTIME } from "./config";
import { WEEKS, buildInstructions, cacheKey, modelFor } from "./prompts";

const ROOT = join(__dirname, "..", "..", "..");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

test("Modellnamen stehen nur in config.ts", () => {
  const hits = [...files(join(ROOT, "src")), ...files(join(ROOT, "scripts"))]
    .filter((f) => !f.endsWith("config.ts") && !f.endsWith(".test.ts"))
    .filter((f) => /["'`](gpt-|text-embedding-|o\d-)/.test(readFileSync(f, "utf8")));
  assert.deepEqual(hits, []);
});

test("Modell und Grenzen pro Aufrufart", () => {
  assert.equal(modelFor("why"), MODEL_RUNTIME);
  assert.equal(modelFor("term"), MODEL_RUNTIME);
  assert.equal(modelFor("card"), MODEL_RUNTIME);
  assert.equal(modelFor("detail"), MODEL_DETAIL);
  assert.deepEqual(MAX_TOKENS, { why: 200, card: 200, term: 120, grade: 100, detail: 400 });
});

test("„Genauer erklären“ hat eigene Cache-Schlüssel", () => {
  assert.equal(cacheKey("detail", { qid: "q1", week: "w1" }), "detail:q:q1");
  assert.equal(cacheKey("detail", { cid: "c1", week: "w1" }), "detail:c:c1");
  assert.notEqual(cacheKey("detail", { qid: "q1", week: "w1" }), cacheKey("why", { qid: "q1", week: "w1", pick: 0 }));
});

// Gemessen: ~4,2 Zeichen pro Token (Gastvorträge-Prompt mit 16.4k Zeichen → 3.830 Input-Tokens).
// 17.000 Zeichen halten einen Aufruf unter dem Ziel von 4.000 Input-Tokens (Warnung erst ab INPUT_TOKEN_WARN).
test("Systemprompt + Spickzettel bleiben unter ~4.000 Tokens", () => {
  assert.ok(INPUT_TOKEN_WARN >= 4000);
  for (const w of WEEKS)
    for (const k of ["why", "card", "term", "detail"] as const) {
      const chars = buildInstructions(k, w, (cheatsheets as Record<string, string>)[w]).length;
      assert.ok(chars < 17_000, `${k}/${w}: ${chars} Zeichen`);
    }
});
