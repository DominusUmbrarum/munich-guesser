import { NextResponse } from "next/server";
import { publicAnonKey, publicSupabaseUrl } from "@/lib/config";
import { currentUser, ownOrigin, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { serviceKey, serviceRpc } from "@/lib/server/supabaseAuth";
import { checkEmail, isLegacyEmail, normalizeEmail } from "@/lib/validate";

export const runtime = "nodejs";
export const maxDuration = 15;

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const limited = rateLimiter(5, 15 * 60_000);

/**
 * Alte Accounts (name@users.muenchen-guessr.app) tragen eine echte E-Mail-Adresse nach.
 * 1) Der bisherige Nutzername wird fest in flash_accounts eingetragen (Login mit Nutzername geht weiter).
 * 2) Supabase schickt einen Bestätigungslink an die neue Adresse; erst nach dem Klick wird sie übernommen.
 * Konto, Nutzer-ID und Lernstand bleiben gleich.
 */
export async function POST(req: Request) {
  if (!serviceKey()) return err("Ist noch nicht eingerichtet.", 503);
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 1_000) return err("Anfrage zu groß.", 413);
  const user = await currentUser(req);
  if (!user) return err("Bitte neu anmelden.", 401);
  if (!isLegacyEmail(user.email)) return err("Dein Account hat schon eine E-Mail-Adresse.", 400);
  if (limited(user.id)) return err("Zu viele Versuche. Bitte in ein paar Minuten nochmal.", 429);

  const body = (await req.json().catch(() => null)) as { email?: unknown } | null;
  const raw = typeof body?.email === "string" ? body.email : "";
  const bad = checkEmail(raw);
  if (bad) return err(bad, 400);
  const email = normalizeEmail(raw);

  // Nutzername aus der alten Adresse sichern (vor dem Wechsel, danach steht er nicht mehr in der Adresse)
  const name = user.email.split("@")[0];
  const claimed = await serviceRpc<string>("flash_set_username", { p_user: user.id, p_username: name });
  if (claimed !== "ok" && claimed !== "exists") {
    console.error("[account] Nutzername nicht übernommen", claimed);
    return err(claimed === undefined ? "Server nicht erreichbar. Bitte später nochmal versuchen." : "Dein Nutzername passt nicht zu den neuen Regeln. Bitte melde dich beim Admin.", 502);
  }

  const redirect = (process.env.APP_URL?.trim() || ownOrigin(req)).replace(/\/+$/, "") + "/";
  let res: Response;
  try {
    res = await fetch(`${publicSupabaseUrl()}/auth/v1/user?redirect_to=${encodeURIComponent(redirect)}`, {
      method: "PUT",
      headers: { apikey: publicAnonKey().key, Authorization: `Bearer ${user.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
  }
  if (res.ok) return NextResponse.json({ ok: true, email, message: `Wir haben dir einen Bestätigungslink an ${email} geschickt. Erst nach dem Klick darauf ist die Adresse eingetragen.` });
  const detail = (await res.json().catch(() => null)) as { error_code?: string; code?: string } | null;
  const code = detail?.error_code ?? detail?.code;
  if (code === "email_exists" || code === "user_already_exists") return err("Diese Adresse kann nicht verwendet werden. Bitte eine andere eingeben.", 409);
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") return err("Gerade werden zu viele E-Mails verschickt. Bitte in ein paar Minuten nochmal.", 429);
  if (code === "email_address_invalid") return err("Bitte eine gültige E-Mail-Adresse eingeben.", 400);
  console.error("[account] E-Mail-Wechsel fehlgeschlagen", res.status, code);
  return err("Hat nicht geklappt. Bitte später nochmal versuchen.", 502);
}
