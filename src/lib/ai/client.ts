"use client";
// Holt KI-Erklärungen: zuerst aus dem Gerät (localStorage), dann über /api/explain (dort Server-Cache, sonst OpenAI).
import { api } from "@/lib/supabase";
import { cacheKey, type ExplainKind, type Target } from "./prompts";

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

export async function explain(kind: ExplainKind, a: Target & { pick?: number; term?: string }): Promise<Explained> {
  const key = cacheKey(kind, a);
  const local = readLocal(key);
  if (local) return { text: local, source: "local" };
  const running = inflight.get(key);
  if (running) return running;
  const p = api<{ text: string; cached: boolean; truncated?: boolean }>("/api/explain", { kind, qid: a.qid, cid: a.cid, pick: a.pick, term: a.term })
    .then((r): Explained => {
      if (!r.truncated) writeLocal(key, r.text);
      return { text: r.text, source: r.cached ? "server" : "new" };
    })
    .finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export const SOURCE_LABEL: Record<Source, string> = { local: "aus Cache (Gerät)", server: "aus Cache (Server)", new: "neu von der KI" };

const SYNCED = "eship-ai-synced";

/** Einmal pro Gerät: Erklärungen aus dem Gerät-Cache in den Server-Cache (Datenbank) übernehmen, damit niemand sie noch einmal bezahlt. */
export async function syncDeviceCache(): Promise<void> {
  try {
    if (localStorage.getItem(SYNCED) === "1") return;
    const entries: { key: string; text: string }[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      const text = k?.startsWith(PREFIX) ? localStorage.getItem(k) : null;
      if (k && text) entries.push({ key: k.slice(PREFIX.length), text });
    }
    for (let i = 0; i < entries.length; i += 100) await api("/api/explain-sync", { entries: entries.slice(i, i + 100) });
    localStorage.setItem(SYNCED, "1");
  } catch {} // beim nächsten Start erneut versuchen
}
