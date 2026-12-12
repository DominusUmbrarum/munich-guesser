// Prompts und Konstanten für die KI-Erklärungen. Reines Modul ohne Browser- oder Node-APIs:
// wird von der API-Route (/api/explain), den Skripten (scripts/ai) und dem Frontend genutzt.

/** Modell für die Erklärungen zur Laufzeit. Hier ändern, um ein anderes Modell zu nutzen. */
export const EXPLAIN_MODEL = "gpt-5.4-nano";
/** Antwortlänge: „Warum ist das richtig?“ (Prüfungsfrage), „Erklär mir das“ (Karteikarte), Begriffserklärung. */
export const MAX_TOKENS = { why: 200, card: 200, term: 120 } as const;

export type ExplainKind = keyof typeof MAX_TOKENS;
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

const RULES: Record<ExplainKind, string> = { why: WHY_RULES, card: CARD_RULES, term: TERM_RULES };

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
  if (r.kind === "card") return `Karteikarte\nFrage: ${r.question}\nAntwort: ${r.answer}`;
  const opts = (r.options ?? []).map((o, i) => `${"abcde"[i]}) ${o}`).join("\n");
  const right = r.picked === r.answer;
  return `Frage: ${r.question}\nOptionen:\n${opts}\nRichtige Antwort: ${r.answer}\nGewählte Antwort: ${r.picked ?? "-"}${right ? " (richtig)" : " (falsch)"}`;
}

/** Normalisierter Begriff für Cache-Schlüssel. */
export const normTerm = (t: string) => t.toLowerCase().replace(/\s+/g, " ").trim();

/** Worauf sich eine Erklärung bezieht: Prüfungsfrage (qid) oder Karteikarte (cid). */
export type Target = { qid?: string; cid?: string; week: Week };

/** Cache-Schlüssel: „Warum richtig“ pro Frage-ID (+ gewählte Option), Karteikarte pro Karten-ID, Begriff pro Begriff + Woche. */
export function cacheKey(kind: ExplainKind, a: Target & { pick?: number; term?: string }): string {
  if (kind === "why") return `why:${a.qid}:${a.pick ?? "-"}`;
  if (kind === "card") return `card:${a.cid}`;
  return `term:${a.week}:${normTerm(a.term ?? "")}`;
}
