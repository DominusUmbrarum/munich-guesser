// Gemeinsame Schutzfunktionen für API-Routen (nur Server).
import { publicAnonKey, publicSupabaseUrl } from "@/lib/config";

/**
 * Nur eingeloggte Nutzer mit bestätigter E-Mail-Adresse. Liefert die Nutzer-ID oder null.
 * Das Token wird bei Supabase geprüft (Signatur, Ablauf, gesperrte Sessions).
 */
export async function loggedInUser(req: Request): Promise<string | null> {
  return (await currentUser(req))?.id ?? null;
}

export type CurrentUser = { id: string; email: string; newEmail: string | null; token: string; providers: string[] };

/** Wie loggedInUser, aber mit E-Mail-Adresse, ausstehender neuer Adresse und dem Token. */
export async function currentUser(req: Request): Promise<CurrentUser | null> {
  const token = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  return userFromToken(token);
}

/** Prüft ein Supabase-Access-Token bei Supabase (wie currentUser, aber ohne Request, z. B. aus einem Cookie). */
export async function userFromToken(token: string | null | undefined): Promise<CurrentUser | null> {
  if (!token || token.length >= 4096) return null;
  try {
    const res = await fetch(`${publicSupabaseUrl()}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: publicAnonKey().key },
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const user = (await res.json().catch(() => null)) as { id?: unknown; email?: unknown; new_email?: unknown; email_confirmed_at?: unknown; identities?: unknown } | null;
    if (typeof user?.id !== "string" || !user.email_confirmed_at) return null;
    return {
      id: user.id,
      email: typeof user.email === "string" ? user.email : "",
      newEmail: typeof user.new_email === "string" && user.new_email ? user.new_email : null,
      token,
      providers: Array.isArray(user.identities) ? user.identities.map((i: { provider?: unknown }) => String(i?.provider ?? "")) : [],
    };
  } catch {
    return null;
  }
}

/** Begrenzung pro Schlüssel (Nutzer-ID, IP, …), best effort pro Server-Instanz. */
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

/** IP des Aufrufers (Vercel setzt x-forwarded-for). */
export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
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

/** Eigene Adresse (für Links in E-Mails). Supabase akzeptiert nur Adressen aus der Redirect-Liste. */
export function ownOrigin(req: Request): string {
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host") ?? "localhost:3000";
  const proto = req.headers.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
