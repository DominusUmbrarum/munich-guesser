import { NextResponse } from "next/server";
import { currentUser, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { serviceKey, serviceRpc } from "@/lib/server/supabaseAuth";
import { checkNewUsername, cleanUsername, isLegacyEmail } from "@/lib/validate";

export const runtime = "nodejs";
export const maxDuration = 15;

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const limited = rateLimiter(10, 15 * 60_000);

/**
 * Nutzername für Accounts ohne Nutzernamen (z. B. nach der ersten Anmeldung mit Google).
 * Gleiche Regeln wie bei der Registrierung; eindeutig ohne Groß-/Kleinschreibung (prüft die Datenbank).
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

  const body = (await req.json().catch(() => null)) as { username?: unknown } | null;
  const raw = typeof body?.username === "string" ? body.username : "";
  const bad = checkNewUsername(raw);
  if (bad) return err(bad, 400);
  const username = cleanUsername(raw);

  const r = await serviceRpc<string>("flash_set_username", { p_user: user.id, p_username: username });
  if (r === "ok") return NextResponse.json({ ok: true, username });
  if (r === "exists") return err("Dein Account hat schon einen Nutzernamen.", 409);
  if (r === "taken") return err("Dieser Nutzername ist schon vergeben.", 409);
  if (r === "invalid") return err("Nutzername: 3–20 Zeichen, nur Buchstaben, Zahlen, _ und Punkt.", 400);
  return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
}
