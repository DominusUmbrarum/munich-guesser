// Einmalig: Liste der wichtigen Fachbegriffe pro Woche (ohne Erklärungen) → src/lib/ai/glossary.json
// Aufruf: npx tsx scripts/ai/build-glossary.ts   (braucht src/lib/ai/cheatsheets.json)
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WEEKS, WEEK_LABEL, type Week } from "../../src/lib/ai/prompts";
import { MODEL_SETUP } from "../../src/lib/ai/config";
import { OUT_DIR, respond } from "./openai";

const PROMPT = `Extrahiere aus dem Spickzettel die wichtigen Fachbegriffe der Vorlesung, die ein Lernender nachschlagen wollen könnte (z. B. "affordable loss", "creative destruction", "vesting", "Business Model Canvas").
Regeln:
- 20 bis 40 Begriffe, auf Englisch, genau so geschrieben wie im Text, ohne Erklärungen.
- Nur echte Fachbegriffe, Modelle, Theorien und Konzepte; keine Firmen- oder Personennamen, keine Allerweltswörter (z. B. "startup", "team", "market").
- Lieber die übliche Kurzform ("effectuation", "Ansoff matrix") als lange Phrasen.`;

async function main() {
  const sheets = JSON.parse(readFileSync(join(OUT_DIR, "cheatsheets.json"), "utf8")) as Record<Week, string>;
  const out = {} as Record<Week, string[]>;
  for (const w of WEEKS) {
    const json = await respond({
      model: MODEL_SETUP,
      instructions: PROMPT,
      input: `${WEEK_LABEL[w]}\n\n${sheets[w]}`,
      maxTokens: 3000,
      effort: "low",
      schema: { name: "glossary", schema: { type: "object", properties: { terms: { type: "array", items: { type: "string" } } }, required: ["terms"], additionalProperties: false } },
    });
    const terms: string[] = JSON.parse(json).terms;
    out[w] = [...new Map(terms.map((t) => [t.trim().toLowerCase(), t.trim()])).values()].filter((t) => t.length > 2);
    console.log(w, out[w].length, out[w].slice(0, 8).join(", "));
  }
  writeFileSync(join(OUT_DIR, "glossary.json"), JSON.stringify(out, null, 1) + "\n");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
