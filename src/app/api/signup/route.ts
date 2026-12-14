import { NextResponse } from "next/server";
import { clientIp, ownOrigin, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { authFetch, emailConfirmationRequired, serviceKey, serviceRpc } from "@/lib/server/supabaseAuth";
import { checkEmail, checkNewPassword, checkNewUsername, cleanUsername, normalizeEmail } from "@/lib/validate";

export const runtime = "nodejs";
export const maxDuration = 15;

const err = (message: string, status: number, code?: string) => NextResponse.json({ error: message, code }, { status });
const limitedIp = rateLimiter(6, 10 * 60_000);

/** Gleiche Antwort, egal ob die E-Mail schon registriert ist (verrät nicht, wer einen Account hat). */
const SENT = { ok: true, message: "Fast geschafft! Wir haben dir einen Bestätigungslink per E-Mail geschickt. Erst nach dem Klick darauf kannst du dich anmelden." };

/**
 * Registrierung mit E-Mail, Nutzername und Passwort über Supabase Auth.
 * Supabase verschickt den Bestätigungslink; der Account ist erst nach dem Klick nutzbar.
 * Der Nutzername wird in der Datenbank (Trigger flash_on_new_user, Migration 0012) eindeutig eingetragen.
 */
export async function POST(req: Request) {
  if (!serviceKey()) return err("Registrierung ist noch nicht eingerichtet.", 503, "not_configured");
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000) return err("Anfrage zu groß.", 413);
  if (limitedIp(clientIp(req))) return err("Zu viele Versuche. Bitte in ein paar Minuten nochmal.", 429, "rate_limit");

  const body = (await req.json().catch(() => null)) as { email?: unknown; username?: unknown; password?: unknown } | null;
  const rawEmail = typeof body?.email === "string" ? body.email : "";
  const rawName = typeof body?.username === "string" ? body.username : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const bad = checkEmail(rawEmail) ?? checkNewUsername(rawName) ?? checkNewPassword(password, [rawName, rawEmail]);
  if (bad) return err(bad, 400, "invalid_input");
  const email = normalizeEmail(rawEmail);
  const username = cleanUsername(rawName);

  // Ohne eingeschaltete E-Mail-Bestätigung in Supabase wäre jeder Account sofort aktiv: dann lieber gar nicht registrieren.
  const confirm = await emailConfirmationRequired();
  if (confirm !== true) {
    console.error("[auth] signup abgelehnt: E-Mail-Bestätigung in Supabase ist aus oder nicht prüfbar");
    return err("Registrierung ist gerade nicht möglich. Bitte später nochmal versuchen.", 503, "confirm_off");
  }

  const taken = await serviceRpc<boolean>("flash_username_taken", { p_username: username });
  if (taken === undefined) return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
  if (taken) return err("Diesen Nutzernamen gibt es schon. Bitte such dir einen anderen aus.", 409, "username_taken");

  const redirect = (process.env.APP_URL?.trim() || ownOrigin(req)).replace(/\/+$/, "") + "/";
  let res: Response;
  try {
    res = await authFetch(`signup?redirect_to=${encodeURIComponent(redirect)}`, {
      body: { email, password, data: { app: "eship", username } },
    });
  } catch {
    return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
  }
  if (res.ok) return NextResponse.json(SENT);

  const detail = (await res.json().catch(() => null)) as { error_code?: string; code?: string; msg?: string; message?: string } | null;
  const code = detail?.error_code ?? detail?.code;
  const text = `${detail?.msg ?? ""} ${detail?.message ?? ""}`;
  // Bereits registrierte E-Mail: gleiche Antwort wie bei Erfolg (keine Auskunft, wer einen Account hat)
  if (code === "user_already_exists" || code === "email_exists") return NextResponse.json(SENT);
  if (code === "weak_password") return err("Dieses Passwort ist zu unsicher (z. B. aus einem bekannten Datenleck). Bitte ein anderes wählen.", 422, "weak_password");
  if (code === "over_email_send_rate_limit" || code === "over_request_rate_limit") return err("Gerade werden zu viele E-Mails verschickt. Bitte in ein paar Minuten nochmal.", 429, "rate_limit");
  if (code === "email_address_invalid") return err("Bitte eine gültige E-Mail-Adresse eingeben.", 400, "invalid_input");
  // Trigger hat den Namen abgelehnt (zwei gleichzeitige Registrierungen mit demselben Namen)
  if (res.status === 500 && /database error/i.test(text)) return err("Diesen Nutzernamen gibt es schon. Bitte such dir einen anderen aus.", 409, "username_taken");
  console.error("[auth] signup failed", res.status, code);
  return err("Registrierung hat nicht geklappt. Bitte später nochmal versuchen.", 502);
}
