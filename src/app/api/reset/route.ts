import { NextResponse } from "next/server";
import { clientIp, ownOrigin, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { authFetch, resolveLoginEmail } from "@/lib/server/supabaseAuth";
import { checkLoginId } from "@/lib/validate";

export const runtime = "nodejs";
export const maxDuration = 15;

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const limitedIp = rateLimiter(5, 15 * 60_000);
const limitedId = rateLimiter(3, 15 * 60_000);

/** Immer dieselbe Antwort: verrät nicht, ob es zu der Eingabe einen Account gibt. */
const SENT = { ok: true, message: "Wenn es zu deiner Eingabe einen Account mit E-Mail-Adresse gibt, haben wir dir einen Link zum Zurücksetzen geschickt." };

/** Passwort vergessen: Supabase schickt einen Link, der auf die Seite zurückführt; dort wird das neue Passwort gesetzt. */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 1_000) return err("Anfrage zu groß.", 413);
  const body = (await req.json().catch(() => null)) as { id?: unknown } | null;
  const id = typeof body?.id === "string" ? body.id.trim() : "";
  if (!checkLoginId(id)) return err("Bitte deine E-Mail-Adresse oder deinen Nutzernamen eingeben.", 400);
  if (limitedIp(clientIp(req)) || limitedId(id.toLowerCase())) return err("Zu viele Versuche. Bitte in ein paar Minuten nochmal.", 429);

  const email = await resolveLoginEmail(id);
  // Fake-Adressen der alten Accounts können keine Mails empfangen
  if (!email || email.endsWith("@users.muenchen-guessr.app")) return NextResponse.json(SENT);
  const redirect = (process.env.APP_URL?.trim() || ownOrigin(req)).replace(/\/+$/, "") + "/";
  try {
    const res = await authFetch(`recover?redirect_to=${encodeURIComponent(redirect)}`, { body: { email } });
    if (!res.ok && res.status !== 429) console.error("[auth] recover failed", res.status);
  } catch {}
  return NextResponse.json(SENT);
}
