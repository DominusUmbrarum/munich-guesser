// Einziger Weg der App zur OpenAI-API (nur Server). Loggt den Verbrauch jedes Aufrufs,
// warnt bei zu viel Input und hält das Tageslimit ein.
import { DAILY_LIMIT, DAILY_USER_LIMIT, INPUT_TOKEN_WARN, REASONING_RUNTIME } from "@/lib/ai/config";
import { publicSupabaseUrl } from "@/lib/config";

const BASE = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

export type Usage = { input: number; cached: number; output: number };
export type AiResult = { ok: true; text: string; complete: boolean; usage: Usage } | { ok: false; message: string; status: number };

type Call = {
  /** Kurzname für das Log, z. B. "why" oder "grade". */
  label: string;
  /** Wer den Aufruf auslöst (für das Tageslimit pro Nutzer). */
  userId: string;
  model: string;
  /** Gleichbleibender Anfang (Regeln + Spickzettel), Zeichen für Zeichen identisch → Prompt-Caching. */
  instructions: string;
  /** Variabler Teil (Frage, Begriff, Antwort). */
  input: string;
  maxTokens: number;
  /** Gleicher Schlüssel für gleichen Anfang, damit OpenAI dieselbe Cache-Maschine trifft. */
  cacheKey: string;
  /** Strukturierte Antwort nach JSON-Schema (strict). */
  schema?: { name: string; schema: object };
};

/** Verbrauch aus der API-Antwort ins Server-Log (Vercel → Logs). */
export function logUsage(label: string, model: string, u: Usage) {
  console.log(`[openai] ${label} model=${model} input=${u.input} cached=${u.cached} output=${u.output}`);
  if (u.input > INPUT_TOKEN_WARN)
    console.warn(`[openai] ⚠️ WARNUNG: ${label} hat ${u.input} Input-Tokens (Grenze ${INPUT_TOKEN_WARN}). Da wird zu viel Material mitgeschickt!`);
}

// --- Tageslimit -------------------------------------------------------------
// Zähler in Supabase (Funktion flash_ai_take_call_user, Migration 0012: pro Nutzer und gesamt), damit er
// über alle Serverless-Instanzen gilt. Fehlt der Service-Key, zählt ersatzweise jede Instanz für sich.
const local = { day: "", calls: 0, users: new Map<string, number>() };
const berlinDay = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Berlin" });

async function takeDailyCall(userId: string): Promise<boolean> {
  const sk = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (sk) {
    try {
      const res = await fetch(`${publicSupabaseUrl()}/rest/v1/rpc/flash_ai_take_call_user`, {
        method: "POST",
        headers: { apikey: sk, Authorization: `Bearer ${sk}`, "Content-Type": "application/json" },
        body: JSON.stringify({ p_user: userId, max_user: DAILY_USER_LIMIT, max_calls: DAILY_LIMIT }),
        cache: "no-store",
        signal: AbortSignal.timeout(4_000),
      });
      if (res.ok) return (await res.json()) === true;
    } catch {}
  }
  const day = berlinDay();
  if (local.day !== day) Object.assign(local, { day, calls: 0, users: new Map() });
  const mine = local.users.get(userId) ?? 0;
  if (local.calls >= DAILY_LIMIT || mine >= DAILY_USER_LIMIT) return false;
  local.calls++;
  local.users.set(userId, mine + 1);
  return true;
}

/** Ein einzelner Aufruf der Responses API, ohne Verlauf. Vorher immer selbst im Cache nachsehen. */
export async function callOpenAI(c: Call): Promise<AiResult> {
  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return { ok: false, message: "Die KI ist gerade nicht eingerichtet.", status: 503 };
  if (!(await takeDailyCall(c.userId))) {
    console.warn(`[openai] Tageslimit ${DAILY_LIMIT} erreicht, ${c.label} abgelehnt`);
    return { ok: false, message: "DAILY_LIMIT", status: 429 };
  }

  let res: Response;
  try {
    res = await fetch(`${BASE}/responses`, {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: c.model,
        instructions: c.instructions,
        input: c.input,
        max_output_tokens: c.maxTokens,
        reasoning: { effort: REASONING_RUNTIME }, // sonst verbraucht das Nachdenken die knappen Tokens
        prompt_cache_key: c.cacheKey,
        store: false,
        ...(c.schema ? { text: { format: { type: "json_schema", name: c.schema.name, schema: c.schema.schema, strict: true } } } : {}),
      }),
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    return { ok: false, message: "Die KI ist gerade nicht erreichbar.", status: 502 };
  }
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.error?.message as string | undefined;
    console.error(`[openai] ${c.label} model=${c.model} Fehler ${res.status}: ${detail ?? ""}`);
    // Details nur ins Server-Log, nicht an den Browser
    if (res.status === 429) return { ok: false, message: "Die KI ist gerade ausgelastet. Bitte später nochmal.", status: 502 };
    return { ok: false, message: "Die KI ist gerade nicht erreichbar.", status: 502 };
  }
  const data = await res.json().catch(() => null);
  const u = data?.usage;
  const usage: Usage = { input: u?.input_tokens ?? 0, cached: u?.input_tokens_details?.cached_tokens ?? 0, output: u?.output_tokens ?? 0 };
  logUsage(c.label, c.model, usage);
  const text = (data?.output ?? [])
    .filter((o: { type: string }) => o.type === "message")
    .flatMap((o: { content: { text?: string }[] }) => o.content.map((x) => x.text ?? ""))
    .join("")
    .trim();
  return { ok: true, text, complete: data?.status === "completed", usage };
}
