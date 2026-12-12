// Einmalig: ordnet jede neue Altklausurfrage per Embedding-Ähnlichkeit einer Vorlesungswoche zu.
// Vergleicht die Frage (Text, richtige Antwort, Erklärung) mit jedem "## "-Abschnitt der Spickzettel;
// die Woche mit dem ähnlichsten Abschnitt gewinnt. → src/lib/ai/neu-weeks.json
// Aufruf: npx tsx scripts/ai/assign-weeks.ts && python3 -I scripts/parse_neue_fragen.py
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WEEKS, type Week } from "../../src/lib/ai/prompts";
import { MODEL_EMBED } from "../../src/lib/ai/config";
import { OUT_DIR, ROOT, embed } from "./openai";

const MODEL = MODEL_EMBED;
type Q = { id: string; q: string; opts: string[]; ans: number; why: string };

const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0); // OpenAI-Embeddings sind normiert

async function main() {
  const sheets = JSON.parse(readFileSync(join(OUT_DIR, "cheatsheets.json"), "utf8")) as Record<Week, string>;
  const chunks: { week: Week; text: string }[] = [];
  for (const w of WEEKS)
    for (const part of sheets[w].split(/^(?=## )/m)) if (part.trim().length > 40) chunks.push({ week: w, text: part.trim() });
  const qs = JSON.parse(readFileSync(join(ROOT, "src", "lib", "neu.json"), "utf8")) as Q[];
  const qText = qs.map((q) => `${q.q}\nAnswer: ${q.opts[q.ans]}\n${q.why}`);
  const [cv, qv] = [await embed(MODEL, chunks.map((c) => c.text)), await embed(MODEL, qText)];
  const weeks: Record<string, Week> = {};
  const counts: Record<string, number> = {};
  qs.forEach((q, i) => {
    let best = -1;
    let week: Week = "w1";
    cv.forEach((v, j) => {
      const s = cos(qv[i], v);
      if (s > best) [best, week] = [s, chunks[j].week];
    });
    weeks[q.id] = week;
    counts[week] = (counts[week] ?? 0) + 1;
  });
  writeFileSync(join(OUT_DIR, "neu-weeks.json"), JSON.stringify({ method: `embeddings (${MODEL}) zu den Spickzettel-Abschnitten`, weeks }, null, 1) + "\n");
  console.log(chunks.length, "Abschnitte;", counts);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
