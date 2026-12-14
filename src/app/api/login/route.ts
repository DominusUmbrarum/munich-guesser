import { NextResponse } from "next/server";
import { clientIp, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { authFetch, resolveLoginEmail } from "@/lib/server/supabaseAuth";
import { checkLoginId, PASSWORD_MAX } from "@/lib/validate";

export const runtime = "nodejs";
export const maxDuration = 15;

const err = (message: string, status: number, code?: string) => NextResponse.json({ error: message, code }, { status });
// Schutz gegen Durchprobieren: pro IP und pro Konto (zusätzlich zu den Limits von Supabase selbst)
const limitedIp = rateLimiter(20, 10 * 60_000);
const limitedId = rateLimiter(8, 10 * 60_000);
const WRONG = "E-Mail/Nutzername oder Passwort stimmt nicht.";

/**
 * Login mit E-Mail ODER Nutzername + Passwort. Der Nutzername wird hier auf dem Server in die E-Mail
 * übersetzt, damit niemand von außen E-Mail-Adressen zu Nutzernamen abfragen kann.
 * Antwort: { access_token, refresh_token } → der Browser übernimmt die Session (supabase.auth.setSession).
 */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000) return err("Anfrage zu groß.", 413);
  const body = (await req.json().catch(() => null)) as { id?: unknown; password?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (!id || !password) return err("Bitte E-Mail/Nutzername und Passwort eingeben.", 400);
  if (!checkLoginId(id) || password.length > PASSWORD_MAX) return err(WRONG, 401, "invalid_credentials");
  if (limitedIp(clientIp(req)) || limitedId(id.toLowerCase())) return err("Zu viele Versuche. Bitte in ein paar Minuten nochmal.", 429, "rate_limit");

  const email = await resolveLoginEmail(id);
  if (!email) return err(WRONG, 401, "invalid_credentials");

  let res: Response;
  try {
    res = await authFetch("token?grant_type=password", { body: { email, password } });
  } catch {
    return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
  }
  const data = (await res.json().catch(() => null)) as {
    access_token?: string;
    refresh_token?: string;
    user?: { email_confirmed_at?: string | null };
    error_code?: string;
    code?: string;
  } | null;
  if (!res.ok) {
    const code = data?.error_code ?? data?.code;
    if (code === "email_not_confirmed") return err("Bitte bestätige zuerst deine E-Mail-Adresse (Link in der Mail). Keine Mail bekommen? Schau auch im Spam-Ordner nach.", 403, "email_not_confirmed");
    if (code === "over_request_rate_limit") return err("Zu viele Versuche. Bitte in ein paar Minuten nochmal.", 429, "rate_limit");
    if (res.status >= 500) return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
    return err(WRONG, 401, "invalid_credentials");
  }
  if (!data?.access_token || !data.refresh_token) return err("Anmeldung hat nicht geklappt. Bitte nochmal versuchen.", 502);
  if (!data.user?.email_confirmed_at) return err("Bitte bestätige zuerst deine E-Mail-Adresse (Link in der Mail).", 403, "email_not_confirmed");
  return NextResponse.json({ access_token: data.access_token, refresh_token: data.refresh_token });
}
