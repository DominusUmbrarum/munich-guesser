import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { DAILY_LIMIT_MESSAGE, MAX_TOKENS, MODEL_RUNTIME } from "@/lib/ai/config";
import { GRADER_PROMPT, GRADER_VERSION, VERDICT_SCHEMA, buildUserMessage, parseVerdict } from "@/lib/grade";
import { cacheGet, cachePut } from "@/lib/server/aiCache";
import { loggedInUser, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { callOpenAI } from "@/lib/server/openai";

export const runtime = "nodejs";
export const maxDuration = 30;


const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });

const rateLimited = rateLimiter(30, 60_000);

export async function POST(req: Request) {
  if (!process.env.OPENAI_API_KEY?.trim()) return err("OPENAI_API_KEY ist in Vercel noch nicht gesetzt.", 503);

  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 30_000) return err("Anfrage zu groß.", 413);

  const uid = await loggedInUser(req);
  if (!uid) return err("Bitte neu anmelden.", 401);
  if (rateLimited(uid)) return err("Zu viele Anfragen. Bitte kurz warten.", 429);

  const body = (await req.json().catch(() => null)) as { front?: unknown; back?: unknown; answer?: unknown } | null;
  const front = typeof body?.front === "string" ? body.front : "";
  const back = typeof body?.back === "string" ? body.back : "";
  const answer = typeof body?.answer === "string" ? body.answer.trim() : "";
  if (!front || !back) return err("Frage oder Musterlösung fehlt.", 400);
  if (front.length > 6000 || back.length > 6000 || answer.length > 2000) return err("Text zu lang.", 413);
  if (!answer) return NextResponse.json({ ergebnis: "falsch", feedback: "Keine Antwort eingegeben." });

  // Antwort-Cache: gleiche Karte + gleiche (normalisierte) Antwort → kein zweiter Aufruf
  const norm = answer.toLowerCase().replace(/\s+/g, " ");
  const ck = `grade${GRADER_VERSION}:` + createHash("sha256").update(`${front}\u0000${back}\u0000${norm}`).digest("hex").slice(0, 32);
  const hit = await cacheGet(ck);
  const cachedVerdict = hit ? parseVerdict(hit) : null;
  if (cachedVerdict) return NextResponse.json(cachedVerdict);

  const r = await callOpenAI({
    label: "grade",
    model: MODEL_RUNTIME,
    instructions: GRADER_PROMPT, // immer gleich → Prompt-Caching
    input: buildUserMessage(front, back, answer),
    maxTokens: MAX_TOKENS.grade,
    cacheKey: "eship-grade",
    schema: VERDICT_SCHEMA,
  });
  if (!r.ok) return err(r.message === "DAILY_LIMIT" ? DAILY_LIMIT_MESSAGE : r.message, r.status);
  const verdict = parseVerdict(r.text);
  if (!verdict) return err("Die KI hat unlesbar geantwortet. Nochmal versuchen.", 502);
  await cachePut({ key: ck, kind: "grade", week: "-", text: JSON.stringify(verdict), model: MODEL_RUNTIME });
  return NextResponse.json(verdict);
}
