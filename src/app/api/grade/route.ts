import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { DAILY_LIMIT_MESSAGE, MAX_TOKENS, MODEL_RUNTIME } from "@/lib/ai/config";
import cheatsheets from "@/lib/ai/cheatsheets.json";
import { WEEKS, WEEK_LABEL, type Week } from "@/lib/ai/prompts";
import { VERDICT_SCHEMA, GRADER_VERSION, buildGraderInstructions, buildUserMessage, parseVerdict } from "@/lib/grade";
import { CARDS, DECK_BY_ID } from "@/lib/plan";
import { cacheGet, cachePut } from "@/lib/server/aiCache";
import { loggedInUser, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { callOpenAI } from "@/lib/server/openai";

export const runtime = "nodejs";
export const maxDuration = 30;


const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));
const SHEETS = cheatsheets as Record<Week, string>;

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });

const rateLimited = rateLimiter(30, 60_000);

export async function POST(req: Request) {
  if (!process.env.OPENAI_API_KEY?.trim()) return err("OPENAI_API_KEY ist in Vercel noch nicht gesetzt.", 503);

  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 30_000) return err("Anfrage zu groß.", 413);

  const uid = await loggedInUser(req);
  if (!uid) return err("Bitte neu anmelden.", 401);
  if (rateLimited(uid)) return err("Zu viele Anfragen. Bitte kurz warten.", 429);

  const body = (await req.json().catch(() => null)) as { cid?: unknown; front?: unknown; back?: unknown; answer?: unknown } | null;
  // Karte bevorzugt aus den eigenen Daten (cid), dann kennt die KI auch die Woche und ihren Spickzettel
  const card = typeof body?.cid === "string" ? CARD_BY_ID.get(body.cid) : undefined;
  const front = card ? card.front : typeof body?.front === "string" ? body.front : "";
  const back = card ? card.back : typeof body?.back === "string" ? body.back : "";
  const deck = card ? DECK_BY_ID.get(card.deck) : undefined;
  const week: Week = deck ? (deck.guest ? "g" : (`w${deck.week}` as Week)) : "g";
  const sheet = card && WEEKS.includes(week) ? (SHEETS[week] ?? "") : "";
  const answer = typeof body?.answer === "string" ? body.answer.trim() : "";
  if (!front || !back) return err("Frage oder Musterlösung fehlt.", 400);
  if (front.length > 6000 || back.length > 6000 || answer.length > 2000) return err("Text zu lang.", 413);
  if (!answer) return NextResponse.json({ ergebnis: "falsch", feedback: "Keine Antwort eingegeben." });

  // Antwort-Cache: gleiche Karte + gleiche (normalisierte) Antwort → kein zweiter Aufruf
  const norm = answer.toLowerCase().replace(/\s+/g, " ");
  const ck = `grade${GRADER_VERSION}:` + createHash("sha256").update(`${sheet ? week : "-"}\u0000${front}\u0000${back}\u0000${norm}`).digest("hex").slice(0, 32);
  const hit = await cacheGet(ck);
  const cachedVerdict = hit ? parseVerdict(hit) : null;
  if (cachedVerdict) return NextResponse.json(cachedVerdict);

  const r = await callOpenAI({
    label: "grade",
    model: MODEL_RUNTIME,
    instructions: buildGraderInstructions(sheet, WEEK_LABEL[week]), // pro Woche gleich → Prompt-Caching
    input: buildUserMessage(front, back, answer),
    maxTokens: MAX_TOKENS.grade,
    cacheKey: `eship-grade-${sheet ? week : "-"}`,
    schema: VERDICT_SCHEMA,
  });
  if (!r.ok) return err(r.message === "DAILY_LIMIT" ? DAILY_LIMIT_MESSAGE : r.message, r.status);
  const verdict = parseVerdict(r.text);
  if (!verdict) return err("Die KI hat unlesbar geantwortet. Nochmal versuchen.", 502);
  await cachePut({ key: ck, kind: "grade", week: "-", text: JSON.stringify(verdict), model: MODEL_RUNTIME });
  return NextResponse.json(verdict);
}
