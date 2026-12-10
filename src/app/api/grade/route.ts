import { NextResponse } from "next/server";
import { publicAnonKey, publicSupabaseUrl } from "@/lib/config";
import { buildMessages, parseVerdict } from "@/lib/grade";

export const runtime = "nodejs";
export const maxDuration = 30;

const MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";
const BASE = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });

/** Nur eingeloggte Nutzer dürfen den OpenAI-Key nutzen. Liefert die Nutzer-ID oder null. */
async function loggedInUser(token: string): Promise<string | null> {
  try {
    const res = await fetch(`${publicSupabaseUrl()}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: publicAnonKey().key },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const id = (await res.json().catch(() => null))?.id;
    return typeof id === "string" ? id : null;
  } catch {
    return null;
  }
}

// Begrenzung pro Nutzer (best effort, pro Server-Instanz): schützt das OpenAI-Guthaben vor Missbrauch.
const LIMIT = 30;
const WINDOW_MS = 60_000;
const hits = new Map<string, number[]>();
function rateLimited(id: string): boolean {
  const now = Date.now();
  const recent = (hits.get(id) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(id, recent);
    return true;
  }
  recent.push(now);
  hits.set(id, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
  return false;
}

/** Anfragen von fremden Webseiten (CSRF) ablehnen. */
function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // z. B. Server-zu-Server; ohne gültiges Token kommt eh niemand durch
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

export async function POST(req: Request) {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return err("OPENAI_API_KEY ist in Vercel noch nicht gesetzt.", 503);

  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 30_000) return err("Anfrage zu groß.", 413);

  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const uid = token && token.length < 4096 ? await loggedInUser(token) : null;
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
