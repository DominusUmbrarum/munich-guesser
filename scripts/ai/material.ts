// Liest das Kursmaterial aus data/material/ und teilt es nach Vorlesungswoche auf (w1–w7, g = Gastvorträge).
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Week } from "../../src/lib/ai/prompts";
import { MATERIAL } from "./openai";

export function materialByWeek(): Record<Week, string> {
  const out = { w1: "", w2: "", w3: "", w4: "", w5: "", w6: "", w7: "", g: "" } as Record<Week, string>;
  for (const f of readdirSync(MATERIAL).sort()) {
    if (!f.endsWith(".txt")) continue;
    const text = readFileSync(join(MATERIAL, f), "utf8");
    if (f.startsWith("Entrepreneurship_Summary")) {
      // Zusammenfassung: Abschnitte „Lecture N ------“ = Woche N
      const parts = text.split(/^Lecture (\d) -+$/m);
      for (let i = 1; i < parts.length; i += 2) out[`w${parts[i]}` as Week] += `\n\n### Zusammenfassung (Lecture ${parts[i]})\n${parts[i + 1].replace(/[ \t]{3,}/g, "  ")}`;
      continue;
    }
    const m = f.match(/^W(\d) /);
    const week = (m ? `w${m[1]}` : "g") as Week;
    out[week] += `\n\n### ${f.replace(/\.txt$/, "")}\n${text}`;
  }
  return out;
}
