// Serverseitiger Cache der KI-Erklärungen in Supabase (Tabelle flash_ai_explanations, Migration 0010).
// Fehlt SUPABASE_SERVICE_ROLE_KEY oder die Tabelle, wird der Cache still übersprungen.
import { publicSupabaseUrl } from "@/lib/config";

const table = () => `${publicSupabaseUrl()}/rest/v1/flash_ai_explanations`;
const headers = (key: string) => ({ apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" });
const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

export async function cacheGet(key: string): Promise<string | null> {
  const sk = serviceKey();
  if (!sk) return null;
  try {
    const res = await fetch(`${table()}?key=eq.${encodeURIComponent(key)}&model=neq.device&select=text`, { headers: headers(sk), cache: "no-store", signal: AbortSignal.timeout(4_000) });
    if (!res.ok) return null;
    const rows = (await res.json()) as { text: string }[];
    return rows[0]?.text ?? null;
  } catch {
    return null;
  }
}

export async function cachePut(row: { key: string; kind: string; week: string; text: string; model: string }): Promise<void> {
  const sk = serviceKey();
  if (!sk) return;
  try {
    await fetch(table(), {
      method: "POST",
      headers: { ...headers(sk), Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(4_000),
    });
  } catch {}
}

/** Mehrere Einträge auf einmal; vorhandene Schlüssel bleiben unverändert (ignore-duplicates). */
export async function cachePutMany(rows: { key: string; kind: string; week: string; text: string; model: string }[]): Promise<boolean> {
  const sk = serviceKey();
  if (!sk || rows.length === 0) return false;
  try {
    const res = await fetch(table(), {
      method: "POST",
      headers: { ...headers(sk), Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(rows),
      signal: AbortSignal.timeout(8_000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
