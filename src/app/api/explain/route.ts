import { NextResponse } from "next/server";
import cheatsheets from "@/lib/ai/cheatsheets.json";
import { EXPLAIN_MODEL, MAX_TOKENS, WEEKS, buildInput, buildInstructions, cacheKey, type ExplainKind, type Week } from "@/lib/ai/prompts";
import { QUESTIONS } from "@/lib/questions";
import { cacheGet, cachePut } from "@/lib/server/aiCache";
import { loggedInUser, rateLimiter, sameOrigin } from "@/lib/server/guard";

export const runtime = "nodejs";
export const maxDuration = 30;

const BASE = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
const BY_ID = new Map(QUESTIONS.map((q) => [q.id, q]));
const SHEETS = cheatsheets as Record<Week, string>;
const rateLimited = rateLimiter(40, 60_000);

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/\s+/g, " ").trim();

/**
 * KI-Erklärung zu einer Karte. Body: { kind: "why" | "term", qid, pick?, term? }.
 * Frage, Lösung und Woche kommen aus den eigenen Daten (nicht vom Client). Mitgeschickt wird nur der
 * Spickzettel der passenden Woche. Kein Verlauf: jeder Aufruf ist eine einzelne Anfrage.
 * Antwort: { text, cached: boolean } (cached = aus dem Server-Cache).
 */
export async function POST(req: Request) {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return err("OPENAI_API_KEY ist in Vercel noch nicht gesetzt.", 503);
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000) return err("Anfrage zu groß.", 413);

  const body = (await req.json().catch(() => null)) as { kind?: unknown; qid?: unknown; pick?: unknown; term?: unknown } | null;
  const kind = body?.kind === "why" || body?.kind === "term" ? (body.kind as ExplainKind) : null;
  const q = typeof body?.qid === "string" ? BY_ID.get(body.qid) : undefined;
  if (!kind || !q) return err("Unbekannte Frage.", 400);
  const week = (WEEKS.includes(q.topic as Week) ? q.topic : "g") as Week;
  const pick = typeof body?.pick === "number" && Number.isInteger(body.pick) && body.pick >= 0 && body.pick < q.opts.length ? body.pick : undefined;
  const term = typeof body?.term === "string" ? body.term.replace(/\s+/g, " ").trim() : "";
  if (kind === "term" && (!term || term.length > 60 || term.split(" ").length > 6)) return err("Bitte einen kurzen Begriff markieren (höchstens 6 Wörter).", 400);
  if (kind === "why" && pick === undefined) return err("Gewählte Antwort fehlt.", 400);

  const ck = cacheKey(kind, { qid: q.id, pick, term, week });
  const hit = await cacheGet(ck);
  if (hit) return NextResponse.json({ text: hit, cached: true });

  const uid = await loggedInUser(req);
  if (!uid) return err("Bitte neu anmelden.", 401);
  if (rateLimited(uid)) return err("Zu viele Anfragen. Bitte kurz warten.", 429);

  const input = buildInput({ kind, week, question: plain(q.q), answer: plain(q.opts[q.ans]), options: q.opts.map(plain), picked: pick !== undefined ? plain(q.opts[pick]) : undefined, term });
  let res: Response;
  try {
    res = await fetch(`${BASE}/responses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: EXPLAIN_MODEL,
        instructions: buildInstructions(kind, week, SHEETS[week] ?? ""), // gleichbleibender Anfang → Prompt-Caching
        input,
        max_output_tokens: MAX_TOKENS[kind],
        reasoning: { effort: "none" }, // sonst verbraucht das Nachdenken die knappen Tokens
        prompt_cache_key: `eship-${kind}-${week}`,
        store: false,
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return err("Die KI ist gerade nicht erreichbar.", 502);
  }
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.error?.message as string | undefined;
    if (res.status === 401) return err("Der OpenAI-Key wurde abgelehnt. Bitte in Vercel prüfen.", 502);
    if (res.status === 429) return err("OpenAI-Limit erreicht (Guthaben oder Rate-Limit).", 502);
    return err(`OpenAI-Fehler ${res.status}${detail ? `: ${detail.slice(0, 120)}` : ""}`, 502);
  }
  const data = await res.json().catch(() => null);
  const text = (data?.output ?? [])
    .filter((o: { type: string }) => o.type === "message")
    .flatMap((o: { content: { text?: string }[] }) => o.content.map((c) => c.text ?? ""))
    .join("")
    .replace(/\*\*|__/g, "") // falls doch Markdown kommt
    .trim();
  if (!text) return err("Die KI hat keine Antwort geliefert. Nochmal versuchen.", 502);
  if (data?.status === "completed") await cachePut({ key: ck, kind, week, text, model: EXPLAIN_MODEL });
  return NextResponse.json({ text, cached: false, truncated: data?.status !== "completed" });
}
