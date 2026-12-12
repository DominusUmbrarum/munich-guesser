// Gemeinsame Schutzfunktionen für API-Routen, die den OpenAI-Key nutzen (nur Server).
import { publicAnonKey, publicSupabaseUrl } from "@/lib/config";

/** Nur eingeloggte Nutzer dürfen den OpenAI-Key nutzen. Liefert die Nutzer-ID oder null. */
export async function loggedInUser(req: Request): Promise<string | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  if (!token || token.length >= 4096) return null;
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

/** Begrenzung pro Nutzer (best effort, pro Server-Instanz). */
export function rateLimiter(limit: number, windowMs: number) {
  const hits = new Map<string, number[]>();
  return (id: string): boolean => {
    const now = Date.now();
    const recent = (hits.get(id) ?? []).filter((t) => now - t < windowMs);
    if (recent.length >= limit) {
      hits.set(id, recent);
      return true;
    }
    recent.push(now);
    hits.set(id, recent);
    if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= windowMs)) hits.delete(k);
    return false;
  };
}

/** Anfragen von fremden Webseiten (CSRF) ablehnen. */
export function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}
