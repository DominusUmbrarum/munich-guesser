import { NextResponse } from "next/server";
import { buildMessages, parseVerdict } from "@/lib/grade";
import { loggedInUser, rateLimiter, sameOrigin } from "@/lib/server/guard";

export const runtime = "nodejs";
export const maxDuration = 30;

const MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const BASE = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });

const rateLimited = rateLimiter(30, 60_000);

export async function POST(req: Request) {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return err("OPENAI_API_KEY ist in Vercel noch nicht gesetzt.", 503);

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

  let res: Response;
  try {
    res = await fetch(`${BASE}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        max_tokens: 200,
        response_format: { type: "json_object" },
        messages: buildMessages(front, back, answer),
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return err("Die KI-Prüfung ist gerade nicht erreichbar.", 502);
  }
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.error?.message as string | undefined;
    if (res.status === 401) return err("Der OpenAI-Key wurde abgelehnt. Bitte in Vercel prüfen.", 502);
    if (res.status === 429) return err("OpenAI-Limit erreicht (Guthaben oder Rate-Limit).", 502);
    return err(`OpenAI-Fehler ${res.status}${detail ? `: ${detail.slice(0, 120)}` : ""}`, 502);
  }
  const data = await res.json().catch(() => null);
  const verdict = parseVerdict(data?.choices?.[0]?.message?.content ?? "");
  if (!verdict) return err("Die KI hat unlesbar geantwortet. Nochmal versuchen.", 502);
  return NextResponse.json(verdict);
}
