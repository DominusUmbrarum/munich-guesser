import { NextResponse } from "next/server";
import cheatsheets from "@/lib/ai/cheatsheets.json";
import { DAILY_LIMIT_MESSAGE, MAX_TOKENS } from "@/lib/ai/config";
import { WEEKS, buildInput, buildInstructions, cacheKey, modelFor, type ExplainKind, type Week } from "@/lib/ai/prompts";
import { CARDS, DECK_BY_ID } from "@/lib/plan";
import { QUESTIONS } from "@/lib/questions";
import { cacheGet, cachePut } from "@/lib/server/aiCache";
import { loggedInUser, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { callOpenAI } from "@/lib/server/openai";

export const runtime = "nodejs";
export const maxDuration = 30;

const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));
const SHEETS = cheatsheets as Record<Week, string>;
const rateLimited = rateLimiter(40, 60_000);

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/**
 * KI-Erklärung. Body: { kind: "why" | "term" | "detail", qid, pick?, term? } (Prüfungsfrage) oder { kind: "card" | "term" | "detail", cid, term? } (Karteikarte).
 * Frage, Lösung und Woche kommen aus den eigenen Daten (nicht vom Client). Mitgeschickt wird nur der
 * Spickzettel der passenden Woche. Kein Verlauf: jeder Aufruf ist eine einzelne Anfrage.
 * Antwort: { text, cached: boolean } (cached = aus dem Server-Cache).
 */
export async function POST(req: Request) {
  if (!process.env.OPENAI_API_KEY?.trim()) return err("Die KI ist gerade nicht eingerichtet.", 503);
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000) return err("Anfrage zu groß.", 413);

  const body = (await req.json().catch(() => null)) as { kind?: unknown; qid?: unknown; cid?: unknown; pick?: unknown; term?: unknown } | null;
  const kind = body?.kind === "why" || body?.kind === "term" || body?.kind === "card" || body?.kind === "detail" ? (body.kind as ExplainKind) : null;
  if (!kind) return err("Unbekannte Anfrage.", 400);
  // Inhalt kommt aus den eigenen Daten, nie vom Client: Prüfungsfrage (qid) oder Karteikarte (cid)
  const q = typeof body?.qid === "string" ? BY_ID.get(body.qid) : undefined;
  const card = !q && typeof body?.cid === "string" ? CARD_BY_ID.get(body.cid) : undefined;
  if (!q && !card) return err("Unbekannte Karte.", 400);
  if ((kind === "why" && !q) || (kind === "card" && !card)) return err("Unbekannte Anfrage.", 400);
  const deck = card ? DECK_BY_ID.get(card.deck) : undefined;
  const week = (q ? (WEEKS.includes(q.topic as Week) ? q.topic : "g") : deck && !deck.guest ? `w${deck.week}` : "g") as Week;
  const pick = q && typeof body?.pick === "number" && Number.isInteger(body.pick) && body.pick >= 0 && body.pick < q.opts.length ? body.pick : undefined;
  const term = typeof body?.term === "string" ? body.term.replace(/\s+/g, " ").trim() : "";
  if (kind === "term" && (!term || term.length > 60 || term.split(" ").length > 6)) return err("Bitte einen kurzen Begriff markieren (höchstens 6 Wörter).", 400);
  if (kind === "why" && pick === undefined) return err("Gewählte Antwort fehlt.", 400);

  const uid = await loggedInUser(req);
  if (!uid) return err("Bitte neu anmelden.", 401);

  const ck = cacheKey(kind, { qid: q?.id, cid: card?.id, pick, term, week });
  const hit = await cacheGet(ck);
  if (hit) return NextResponse.json({ text: hit, cached: true });

  if (rateLimited(uid)) return err("Zu viele Anfragen. Bitte kurz warten.", 429);

  const input = q
    ? buildInput({ kind, week, question: plain(q.q), answer: plain(q.opts[q.ans]), options: q.opts.map(plain), picked: pick !== undefined ? plain(q.opts[pick]) : undefined, term })
    : buildInput({ kind, week, question: plain(card!.front), answer: plain(card!.back.replace(/<li[^>]*>/gi, " · ")), term });
  const model = modelFor(kind);
  const r = await callOpenAI({
    label: kind,
    userId: uid,
    model,
    instructions: buildInstructions(kind, week, SHEETS[week] ?? ""), // gleichbleibender Anfang → Prompt-Caching
    input,
    maxTokens: MAX_TOKENS[kind],
    cacheKey: `eship-${kind}-${week}`,
  });
  if (!r.ok) return err(r.message === "DAILY_LIMIT" ? DAILY_LIMIT_MESSAGE : r.message, r.status);
  const text = r.text.replace(/\*\*|__/g, "").trim(); // falls doch Markdown kommt
  if (!text) return err("Die KI hat keine Antwort geliefert. Nochmal versuchen.", 502);
  if (r.complete) await cachePut({ key: ck, kind, week, text, model });
  return NextResponse.json({ text, cached: false, truncated: !r.complete });
}
