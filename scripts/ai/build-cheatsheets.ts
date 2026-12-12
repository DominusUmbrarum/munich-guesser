// Einmalig: erzeugt pro Vorlesungswoche einen Spickzettel aus dem Kursmaterial → src/lib/ai/cheatsheets.json
// Aufruf: npx tsx scripts/ai/build-cheatsheets.ts [w1 w2 …]   (ohne Argument: alle Wochen)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { WEEKS, WEEK_LABEL, type Week } from "../../src/lib/ai/prompts";
import { materialByWeek } from "./material";
import { OUT_DIR, respond } from "./openai";

/** Modell nur für dieses einmalige Skript (Qualität vor Preis). */
const CHEATSHEET_MODEL = "gpt-5.4";

const PROMPT = `Du erstellst Spickzettel für die TUM-Klausur "Foundations of Entrepreneurial Business" (Multiple Choice).
Ein KI-Tutor bekommt später genau diesen Spickzettel als einziges Kursmaterial, um Begriffe und Antworten zu erklären.

Regeln:
- Schreibe auf Englisch, mit den Fachbegriffen genau so, wie sie in der Vorlesung heißen.
- Nimm alles auf, was in einer Multiple-Choice-Frage abgefragt werden kann: Definitionen, Modelle und Frameworks mit allen Elementen, Abgrenzungen (X vs. Y), Studienergebnisse, Zahlen, Beispiele aus der Vorlesung (Firmen, Personen) und typische Fallen.
- Nur Inhalte aus dem Material, nichts erfinden. Die Transkripte sind automatisch erstellt: korrigiere offensichtlich falsch erkannte Namen und Begriffe.
- Format: Markdown, eine "## "-Überschrift pro Thema, darunter knappe Stichpunkte.
- Länge: 900 bis 1400 Wörter.`;

const GUEST_EXTRA = `
- Das Material sind Gastvorträge: ein "## "-Abschnitt pro Gastvortrag (Name der Sprecher, Start-up, was es macht, Kernaussagen, Zahlen, Lessons learned, Bezug zu Vorlesungsbegriffen). Länge: 1200 bis 2000 Wörter.`;

async function main() {
  const file = join(OUT_DIR, "cheatsheets.json");
  const out: Partial<Record<Week, string>> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};
  const mat = materialByWeek();
  const which = (process.argv.slice(2) as Week[]).filter((w) => WEEKS.includes(w));
  for (const w of which.length ? which : WEEKS) {
    process.stdout.write(`${w} (${mat[w].split(/\s+/).length} Wörter Material) … `);
    out[w] = (
      await respond({
        model: CHEATSHEET_MODEL,
        instructions: PROMPT + (w === "g" ? GUEST_EXTRA : ""),
        input: `${WEEK_LABEL[w]}\n\nMATERIAL:\n${mat[w]}`,
        maxTokens: 16000,
        effort: "medium",
      })
    ).trim();
    console.log(`${out[w]!.split(/\s+/).length} Wörter`);
    writeFileSync(file, JSON.stringify(out, null, 1) + "\n");
  }
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
