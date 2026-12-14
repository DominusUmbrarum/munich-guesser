import { NextResponse } from "next/server";
import { publicAnonKey, publicSupabaseUrl } from "@/lib/config";
import { currentUser, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { serviceKey, serviceRpc } from "@/lib/server/supabaseAuth";
import { checkNewPassword, checkNewUsername, cleanUsername, isLegacyEmail, PASSWORD_MAX } from "@/lib/validate";

export const runtime = "nodejs";
export const maxDuration = 15;

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const limited = rateLimiter(10, 15 * 60_000);

/**
 * Account vervollständigen (z. B. nach der ersten Anmeldung mit Google): Nutzername und – wenn der
 * Account noch kein Passwort hat (nur Google) – ein sicheres Passwort. Gleiche Regeln wie bei der
 * Registrierung; Nutzername eindeutig ohne Groß-/Kleinschreibung (prüft die Datenbank).
 * Wer schon einen Nutzernamen hat, kann ihn hier nicht ändern.
 */
export async function POST(req: Request) {
  if (!serviceKey()) return err("Ist noch nicht eingerichtet.", 503);
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 1_000) return err("Anfrage zu groß.", 413);
  const user = await currentUser(req);
  if (!user) return err("Bitte neu anmelden.", 401);
  if (isLegacyEmail(user.email)) return err("Dein Account hat schon einen Nutzernamen.", 400);
  if (limited(user.id)) return err("Zu viele Versuche. Bitte in ein paar Minuten nochmal.", 429);

  const body = (await req.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  const raw = typeof body?.username === "string" ? body.username : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const needsPassword = !user.providers.includes("email");
  const bad = checkNewUsername(raw) ?? (needsPassword ? checkNewPassword(password, [raw, user.email]) : null);
  if (bad) return err(bad, 400);
  const username = cleanUsername(raw);

  // Name vorab prüfen, damit bei vergebenem Namen nicht schon das Passwort gesetzt wird
  const taken = await serviceRpc<boolean>("flash_username_taken", { p_username: username, p_exclude: user.id });
  if (taken === undefined) return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
  if (taken) return err("Dieser Nutzername ist schon vergeben.", 409);

  if (needsPassword && password.length <= PASSWORD_MAX) {
    let res: Response;
    try {
      res = await fetch(`${publicSupabaseUrl()}/auth/v1/user`, {
        method: "PUT",
        headers: { apikey: publicAnonKey().key, Authorization: `Bearer ${user.token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
    }
    if (!res.ok) {
      const detail = (await res.json().catch(() => null)) as { error_code?: string; code?: string } | null;
      const code = detail?.error_code ?? detail?.code;
      if (code === "weak_password") return err("Dieses Passwort ist zu unsicher (z. B. aus einem bekannten Datenleck). Bitte ein anderes wählen.", 422);
      if (code === "reauthentication_needed") return err("Bitte melde dich einmal ab und wieder mit Google an, dann nochmal versuchen.", 401);
      console.error("[account] Passwort setzen fehlgeschlagen", res.status, code);
      return err("Hat nicht geklappt. Bitte später nochmal versuchen.", 502);
    }
  }

  const r = await serviceRpc<string>("flash_set_username", { p_user: user.id, p_username: username });
  if (r === "ok") return NextResponse.json({ ok: true, username });
  if (r === "exists") return err("Dein Account hat schon einen Nutzernamen.", 409);
  if (r === "taken") return err("Dieser Nutzername ist schon vergeben.", 409);
  if (r === "invalid") return err("Nutzername: 3–20 Zeichen, nur Buchstaben, Zahlen, _ und Punkt.", 400);
  return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
}
