// Zugriff auf Supabase Auth und die Server-Funktionen der Datenbank (nur Server).
// Der Service-Role-Key kommt ausschließlich aus der Umgebungsvariable SUPABASE_SERVICE_ROLE_KEY.
import { publicAnonKey, publicSupabaseUrl } from "@/lib/config";

export const serviceKey = () => process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || null;

/** Aufruf einer Datenbankfunktion mit dem Service-Role-Key. undefined = Fehler. */
export async function serviceRpc<T>(fn: string, args: Record<string, unknown>): Promise<T | undefined> {
  const sk = serviceKey();
  if (!sk) return undefined;
  try {
    const res = await fetch(`${publicSupabaseUrl()}/rest/v1/rpc/${fn}`, {
      method: "POST",
      headers: { apikey: sk, Authorization: `Bearer ${sk}`, "Content-Type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });
    if (!res.ok) {
      console.error(`[auth] rpc ${fn} ${res.status}`);
      return undefined;
    }
    return (await res.json()) as T;
  } catch {
    return undefined;
  }
}

/** Aufruf der öffentlichen Auth-API (mit dem öffentlichen Anon-Key, wie aus dem Browser). */
export async function authFetch(path: string, init: { method?: string; body?: unknown } = {}): Promise<Response> {
  return fetch(`${publicSupabaseUrl()}/auth/v1/${path}`, {
    method: init.method ?? "POST",
    headers: { apikey: publicAnonKey().key, "Content-Type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
}

let settingsCache: { at: number; autoconfirm: boolean | null } = { at: 0, autoconfirm: null };

/**
 * Ist die E-Mail-Bestätigung in Supabase eingeschaltet? (Authentication → Sign In / Providers → „Confirm email“).
 * Ohne sie würde jede Registrierung sofort freigeschaltet; dann lehnt /api/signup ab (fail closed).
 */
export async function emailConfirmationRequired(): Promise<boolean | null> {
  if (Date.now() - settingsCache.at < 5 * 60_000 && settingsCache.autoconfirm !== null) return !settingsCache.autoconfirm;
  try {
    const res = await authFetch("settings", { method: "GET" });
    if (!res.ok) return null;
    const s = (await res.json()) as { mailer_autoconfirm?: unknown };
    if (typeof s.mailer_autoconfirm !== "boolean") return null;
    settingsCache = { at: Date.now(), autoconfirm: s.mailer_autoconfirm };
    return !s.mailer_autoconfirm;
  } catch {
    return null;
  }
}

/** E-Mail-Adresse zu einer Login-Kennung (E-Mail oder Nutzername). null = unbekannt. */
export async function resolveLoginEmail(id: string): Promise<string | null> {
  const v = id.trim();
  if (v.includes("@")) return v.toLowerCase();
  const email = await serviceRpc<string | null>("flash_login_email", { p_username: v });
  return typeof email === "string" && email ? email : null;
}
