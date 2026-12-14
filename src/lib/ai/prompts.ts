// Prompts und Konstanten für die KI-Erklärungen. Reines Modul ohne Browser- oder Node-APIs:
// wird von der API-Route (/api/explain), den Skripten (scripts/ai) und dem Frontend genutzt.

// Modelle und Token-Grenzen stehen in ./config.ts.
import { MODEL_DETAIL, MODEL_RUNTIME } from "./config";

export type ExplainKind = "why" | "card" | "term" | "detail";
/** Welches Modell eine Erklärungsart nutzt: nur „Genauer erklären“ nimmt das größere Modell. */
export const modelFor = (kind: ExplainKind) => (kind === "detail" ? MODEL_DETAIL : MODEL_RUNTIME);
export type Week = "w1" | "w2" | "w3" | "w4" | "w5" | "w6" | "w7" | "g";
export const WEEKS: Week[] = ["w1", "w2", "w3", "w4", "w5", "w6", "w7", "g"];
export const WEEK_LABEL: Record<Week, string> = {
  w1: "Woche 1: Intro & Personality",
  w2: "Woche 2: Opportunity & Effectuation",
  w3: "Woche 3: Design Thinking",
  w4: "Woche 4: Business Models",
  w5: "Woche 5: Finance & Teams",
  w6: "Woche 6: Strategy & Growth",
  w7: "Woche 7: Sustainable & Social",
  g: "Gastvorträge",
};

const TERM_RULES = `Du bist ein Tutor für die TUM-Klausur "Foundations of Entrepreneurial Business".
Der Lernende klickt auf einen Begriff in einer Karteikarte und will ihn kurz verstehen.

Regeln:
- Antworte auf Englisch.
- Maximal 2 Sätze, insgesamt höchstens 50 Wörter.
- Satz 1: Was der Begriff bedeutet, so wie er in der Vorlesung definiert wird.
- Satz 2: Ein Beispiel aus der Vorlesung oder die Abgrenzung zu einem Begriff, mit dem er oft verwechselt wird.
- Erkläre den Begriff so, dass er zur gezeigten Frage passt.
- Stütze dich nur auf das Kursmaterial. Steht der Begriff dort nicht, gib eine allgemeine Kurzdefinition und schreibe davor "(nicht im Kursmaterial)".
- Keine Einleitung, keine Wiederholung des Begriffs am Anfang.
- Reiner Text ohne Markdown (keine Sternchen, keine Aufzählungen).`;

const WHY_RULES = `Du bist ein Tutor für die TUM-Klausur "Foundations of Entrepreneurial Business".
Der Lernende hat eine Multiple-Choice-Frage beantwortet und will kurz verstehen, warum die richtige Antwort stimmt.

Regeln:
- Antworte auf Englisch.
- Maximal 3 Sätze, insgesamt höchstens 70 Wörter.
- Satz 1: Warum die richtige Antwort stimmt, so wie es in der Vorlesung erklärt wird.
- Satz 2: Hat der Lernende eine falsche Antwort gewählt: warum genau diese Antwort falsch ist. Hat er richtig geantwortet: woran man die falschen Optionen erkennt.
- Stütze dich nur auf das Kursmaterial. Steht das Thema dort nicht, antworte trotzdem kurz und schreibe davor "(nicht im Kursmaterial)".
- Keine Einleitung, keine Wiederholung der Frage.
- Reiner Text ohne Markdown (keine Sternchen, keine Aufzählungen).`;

const CARD_RULES = `Du bist ein Tutor für die TUM-Klausur "Foundations of Entrepreneurial Business".
Der Lernende sieht eine Karteikarte (Frage und Antwort) und will kurz verstehen, warum die Antwort so ist.

Regeln:
- Antworte auf Englisch.
- Maximal 3 Sätze, insgesamt höchstens 70 Wörter.
- Satz 1: Der Kern der Antwort in eigenen Worten, so wie es in der Vorlesung erklärt wird (warum das so ist).
- Satz 2: Ein Beispiel aus der Vorlesung oder eine typische Verwechslung, auf die man in der Klausur achten muss.
- Stütze dich nur auf das Kursmaterial. Steht das Thema dort nicht, antworte trotzdem kurz und schreibe davor "(nicht im Kursmaterial)".
- Keine Einleitung, keine Wiederholung der Frage.
- Reiner Text ohne Markdown (keine Sternchen, keine Aufzählungen).`;

const DETAIL_RULES = `Du bist ein Tutor für die TUM-Klausur "Foundations of Entrepreneurial Business".
Der Lernende hat die Kurzerklärung schon gesehen und will das Thema jetzt genauer verstehen.

Regeln:
- Antworte auf Englisch.
- Höchstens 6 Sätze, insgesamt höchstens 150 Wörter.
- Erkläre das zugrunde liegende Konzept so, wie es in der Vorlesung definiert wird, und warum die richtige Antwort daraus folgt.
- Bei einer Multiple-Choice-Frage: sag zu jeder falschen Option in einem kurzen Satz, warum sie nicht passt.
- Nenne ein Beispiel aus der Vorlesung und einen typischen Klausur-Fallstrick.
- Stütze dich nur auf das Kursmaterial. Steht das Thema dort nicht, antworte trotzdem kurz und schreibe davor "(nicht im Kursmaterial)".
- Keine Einleitung, keine Wiederholung der Frage.
- Reiner Text ohne Markdown (keine Sternchen, keine Aufzählungen).`;

const RULES: Record<ExplainKind, string> = { why: WHY_RULES, card: CARD_RULES, term: TERM_RULES, detail: DETAIL_RULES };

/**
 * System-Prompt: Regeln + Spickzettel der Woche. Bleibt pro (Art, Woche) immer gleich und steht vorne,
 * damit das Prompt-Caching von OpenAI greift. Alles, was sich pro Klick ändert, kommt in buildInput().
 */
export function buildInstructions(kind: ExplainKind, week: Week, cheatsheet: string): string {
  return `${RULES[kind]}\n\nKURSMATERIAL (${WEEK_LABEL[week]}):\n${cheatsheet}`;
}

export type ExplainRequest = {
  kind: ExplainKind;
  week: Week;
  question: string; // Fragetext bzw. Vorderseite der Karteikarte
  answer: string; // richtige Antwort bzw. Rückseite (Text)
  options?: string[]; // nur „why“: alle Optionen
  picked?: string; // nur „why“: gewählte Antwort (Text)
  term?: string; // nur „term“
};

export function buildInput(r: ExplainRequest): string {
  if (r.kind === "term") return `Begriff: ${r.term}\nKontext der Karte: ${r.question}\nRichtige Antwort: ${r.answer}`;
  if (r.kind === "card" || (r.kind === "detail" && !r.options)) return `Karteikarte\nFrage: ${r.question}\nAntwort: ${r.answer}`;
  const opts = (r.options ?? []).map((o, i) => `${"abcde"[i]}) ${o}`).join("\n");
  if (r.kind === "detail") return `Frage: ${r.question}\nOptionen:\n${opts}\nRichtige Antwort: ${r.answer}`;
  const right = r.picked === r.answer;
  return `Frage: ${r.question}\nOptionen:\n${opts}\nRichtige Antwort: ${r.answer}\nGewählte Antwort: ${r.picked ?? "-"}${right ? " (richtig)" : " (falsch)"}`;
}

/** Normalisierter Begriff für Cache-Schlüssel. */
export const normTerm = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

/** Worauf sich eine Erklärung bezieht: Prüfungsfrage (qid) oder Karteikarte (cid). */
export type Target = { qid?: string; cid?: string; week: Week };

/** Cache-Schlüssel: „Warum richtig“ pro Frage-ID (+ gewählte Option), Karteikarte pro Karten-ID, Begriff pro Begriff + Woche, „Genauer erklären“ separat pro Frage/Karte. */
export function cacheKey(kind: ExplainKind, a: Target & { pick?: number; term?: string }): string {
  if (kind === "detail") return a.qid ? `detail:q:${a.qid}` : `detail:c:${a.cid}`;
  if (kind === "why") return `why:${a.qid}:${a.pick ?? "-"}`;
  if (kind === "card") return `card:${a.cid}`;
  return `term:${a.week}:${normTerm(a.term ?? "")}`;
}

export type ParsedKey =
  | { kind: "why"; qid: string; pick: number }
  | { kind: "card"; cid: string }
  | { kind: "detail"; qid?: string; cid?: string }
  | { kind: "term"; week: Week; term: string };

/** Gegenstück zu cacheKey(): zerlegt einen Schlüssel strukturell (ob qid/cid existieren, prüft der Aufrufer). null = ungültig. */
export function parseCacheKey(key: string): ParsedKey | null {
  if (key.length > 200) return null;
  const id = (s: string) => /^[\w.-]{1,80}$/.test(s);
  const [kind, ...rest] = key.split(":");
  const tail = rest.join(":");
  if (kind === "why") {
    const m = /^([\w.-]{1,80}):(\d{1,2})$/.exec(tail);
    return m ? { kind, qid: m[1], pick: Number(m[2]) } : null;
  }
  if (kind === "card") return id(tail) ? { kind, cid: tail } : null;
  if (kind === "detail") {
    const m = /^([qc]):([\w.-]{1,80})$/.exec(tail);
    return m ? (m[1] === "q" ? { kind, qid: m[2] } : { kind, cid: m[2] }) : null;
  }
  if (kind === "term") {
    const i = tail.indexOf(":");
    const week = tail.slice(0, i) as Week;
    const term = tail.slice(i + 1);
    if (i < 0 || !WEEKS.includes(week) || !term || term.length > 60 || term.split(" ").length > 6 || term !== normTerm(term)) return null;
    return { kind, week, term };
  }
  return null;
}
