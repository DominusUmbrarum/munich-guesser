// Kleine OpenAI-Hilfen für die einmaligen Skripte (nicht zur Laufzeit der App).
// Die Skripte laufen NUR manuell per Befehl (npx tsx scripts/ai/…), nie aus der App, beim Build oder auf Vercel.
// Key: OPENAI_API_KEY aus der Umgebung oder aus .env im Projektordner (.env steht in .gitignore).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const ROOT = join(__dirname, "..", "..");
export const MATERIAL = join(ROOT, "data", "material");
export const OUT_DIR = join(ROOT, "src", "lib", "ai");

function loadKey(): string {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  const env = join(ROOT, ".env");
  if (existsSync(env)) {
    const m = readFileSync(env, "utf8").match(/^OPENAI_API_KEY=(.+)$/m);
    if (m) return m[1].trim().replace(/^["']|["']$/g, "");
  }
  throw new Error("OPENAI_API_KEY fehlt (Umgebung oder .env).");
}

const BASE = (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

if (process.env.VERCEL || process.env.NEXT_RUNTIME) throw new Error("scripts/ai sind einmalige Skripte und dürfen nicht in der App oder auf Vercel laufen.");

async function post(path: string, body: unknown): Promise<any> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(`${BASE}${path}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${loadKey()}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) return res.json();
    const text = await res.text();
    if (attempt < 4 && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    throw new Error(`OpenAI ${res.status}: ${text.slice(0, 300)}`);
  }
}

/** Responses API, gibt den Text der Antwort zurück. */
export async function respond(opts: { model: string; instructions: string; input: string; maxTokens: number; effort?: string; schema?: { name: string; schema: object } }): Promise<string> {
  const data = await post("/responses", {
    model: opts.model,
    instructions: opts.instructions,
    input: opts.input,
    max_output_tokens: opts.maxTokens,
    reasoning: { effort: opts.effort ?? "low" },
    ...(opts.schema ? { text: { format: { type: "json_schema", name: opts.schema.name, schema: opts.schema.schema, strict: true } } } : {}),
  });
  const u = data.usage ?? {};
  console.log(`[openai] setup model=${opts.model} input=${u.input_tokens} cached=${u.input_tokens_details?.cached_tokens ?? 0} output=${u.output_tokens}`);
  if (data.status !== "completed") throw new Error(`Antwort unvollständig: ${data.status} ${JSON.stringify(data.incomplete_details)}`);
  return data.output.filter((o: any) => o.type === "message").flatMap((o: any) => o.content.map((c: any) => c.text)).join("");
}

export async function embed(model: string, input: string[]): Promise<number[][]> {
  const out: number[][] = [];
  for (let i = 0; i < input.length; i += 100) {
    const data = await post("/embeddings", { model, input: input.slice(i, i + 100) });
    console.log(`[openai] setup model=${model} input=${data.usage?.total_tokens}`);
    out.push(...data.data.map((d: any) => d.embedding));
  }
  return out;
}
