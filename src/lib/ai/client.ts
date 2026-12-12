"use client";
// Holt KI-Erklärungen: zuerst aus dem Gerät (localStorage), dann über /api/explain (dort Server-Cache, sonst OpenAI).
import { api } from "@/lib/supabase";
import { cacheKey, type ExplainKind, type Week } from "./prompts";

export type Source = "local" | "server" | "new";
export type Explained = { text: string; source: Source };

const PREFIX = "eship-ai:";

function readLocal(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}
function writeLocal(key: string, text: string) {
  try {
    localStorage.setItem(PREFIX + key, text);
  } catch {}
}

// laufende Anfragen teilen, damit ein doppelter Klick (oder React-StrictMode) nicht zweimal bezahlt wird
const inflight = new Map<string, Promise<Explained>>();

export async function explain(kind: ExplainKind, a: { qid: string; week: Week; pick?: number; term?: string }): Promise<Explained> {
  const key = cacheKey(kind, a);
  const local = readLocal(key);
  if (local) return { text: local, source: "local" };
  const running = inflight.get(key);
  if (running) return running;
  const p = api<{ text: string; cached: boolean; truncated?: boolean }>("/api/explain", { kind, qid: a.qid, pick: a.pick, term: a.term })
    .then((r): Explained => {
      if (!r.truncated) writeLocal(key, r.text);
      return { text: r.text, source: r.cached ? "server" : "new" };
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export const SOURCE_LABEL: Record<Source, string> = { local: "aus Cache (Gerät)", server: "aus Cache (Server)", new: "neu von der KI" };
