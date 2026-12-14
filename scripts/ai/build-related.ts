// Einmalig: findet zu jeder Karteikarte die Prüfungsfragen, die genau ihr Wissen abfragen → src/lib/related.json
// 1. Embeddings (Karte: Frage + Antwort; Prüfungsfrage: Text + richtige Antwort + Erklärung), Kandidaten aus derselben Woche
// 2. KI prüft jeden Kandidaten: Hilft die Karte wirklich, diese Frage zu beantworten?
// Aufruf: npx tsx scripts/ai/build-related.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { MODEL_EMBED, MODEL_SETUP } from "../../src/lib/ai/config";
import { ROOT, embed, respond } from "./openai";

type Q = { id: string; kind: string; topic: string; sub: string; q: string; opts: string[]; ans: number; why: string };
type C = { id: string; deck: string; front: string; back: string; exam: string; topic: string };

const LIB = join(ROOT, "src", "lib");
const read = (f: string) => JSON.parse(readFileSync(join(LIB, f), "utf8"));
const strip = (h: string) => h.replace(/<[^>]+>/g, " ").replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();
const cos = (a: number[], b: number[]) => a.reduce((s, x, i) => s + x * b[i], 0);
const CANDIDATES = 14;
const MAX = 8;
// Gleiche Frage in mehreren Quellen: nur einmal zeigen, in dieser Reihenfolge bevorzugt
const RANK: Record<string, number> = { exam: 0, alt: 1, neu: 2, feeb: 3, practice: 4 };

const PROMPT = `You match flashcards to multiple-choice exam questions for the TUM course "Foundations of Entrepreneurial Business".
For each candidate question decide: does knowing this flashcard's content directly help to answer the question (same concept, model, study, guest speaker fact or definition)?
Mark "related": true only if the card's content is clearly what the question tests. Loosely on-topic questions (same lecture, different concept) are false.
Return every candidate id exactly once.`;

const SCHEMA = {
  name: "related",
  schema: {
    type: "object",
    additionalProperties: false,
    properties: {
      items: {
        type: "array",
        items: { type: "object", additionalProperties: false, properties: { id: { type: "string" }, related: { type: "boolean" } }, required: ["id", "related"] },
      },
    },
    required: ["items"],
  },
};

async function pool<T, R>(items: T[], n: number, fn: (t: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i], i);
      }
    }),
  );
  return out;
}

async function main() {
  const cards = (read("cards.json") as { cards: C[] }).cards;
  const all = [...read("questions.json"), ...read("feeb.json"), ...read("alt.json"), ...read("neu.json")] as Q[];
  const seen = new Map<string, Q>();
  for (const q of [...all].sort((a, b) => RANK[a.kind] - RANK[b.kind])) {
    const key = strip(q.q).toLowerCase().replace(/[^a-z0-9]/g, "");
    if (!seen.has(key)) seen.set(key, q);
  }
  const qs = [...seen.values()];
  console.log(`${cards.length} Karten, ${qs.length} Fragen (${all.length} vor dem Entfernen doppelter)`);

  const cv = await embed(MODEL_EMBED, cards.map((c) => `${c.topic}\n${strip(c.front)}\n${strip(c.back)}`));
  const qv = await embed(MODEL_EMBED, qs.map((q) => `${strip(q.q)}\nAnswer: ${strip(q.opts[q.ans] ?? "")}\n${strip(q.why)}`));

  const related: Record<string, string[]> = {};
  let done = 0;
  await pool(cards, 8, async (c, i) => {
    const week = c.deck.replace(/g$/, "");
    const guest = c.deck.endsWith("g");
    const cands = qs
      .map((q, j) => ({ q, s: cos(cv[i], qv[j]) }))
      .filter(({ q }) => (guest ? q.topic === "g" : q.topic === week))
      .sort((a, b) => b.s - a.s)
      .slice(0, CANDIDATES);
    const input =
      `FLASHCARD (${c.topic})\nQ: ${strip(c.front)}\nA: ${strip(c.back)}\n\nCANDIDATES:\n` +
      cands.map(({ q }) => `[${q.id}] ${strip(q.q)}\n  correct: ${strip(q.opts[q.ans] ?? "")}`).join("\n");
    const res = JSON.parse(await respond({ model: MODEL_SETUP, instructions: PROMPT, input, maxTokens: 4000, effort: "low", schema: SCHEMA })) as { items: { id: string; related: boolean }[] };
    const ok = new Set(res.items.filter((x) => x.related).map((x) => x.id));
    related[c.id] = cands.filter(({ q }) => ok.has(q.id)).slice(0, MAX).map(({ q }) => q.id);
    if (++done % 25 === 0) console.log(`${done}/${cards.length}`);
  });

  const ordered: Record<string, string[]> = Object.fromEntries(cards.map((c): [string, string[]] => [c.id, related[c.id] ?? []]).filter(([, v]) => v.length));
  writeFileSync(
    join(LIB, "related.json"),
    JSON.stringify({ method: `${MODEL_EMBED} Kandidaten (gleiche Woche, top ${CANDIDATES}), geprüft von ${MODEL_SETUP}`, related: ordered }, null, 1) + "\n",
  );
  const n = Object.values(ordered).map((v) => v.length);
  console.log(`${n.length}/${cards.length} Karten mit Fragen, im Schnitt ${(n.reduce((a, b) => a + b, 0) / Math.max(1, n.length)).toFixed(1)}`);
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
