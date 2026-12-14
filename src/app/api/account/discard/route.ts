import { NextResponse } from "next/server";
import { publicSupabaseUrl } from "@/lib/config";
import { currentUser, rateLimiter, sameOrigin } from "@/lib/server/guard";
import { serviceKey, serviceRpc } from "@/lib/server/supabaseAuth";

export const runtime = "nodejs";
export const maxDuration = 15;

const err = (message: string, status: number) => NextResponse.json({ error: message }, { status });
const limited = rateLimiter(5, 15 * 60_000);

/**
 * Einen gerade aus Versehen mit Google angelegten, leeren Account wieder löschen
 * (z. B. wenn man eigentlich schon einen alten Account mit Nutzername hat).
 * Die Datenbank prüft vorher: nur Google, jünger als 1 Stunde, kein Nutzername, keinerlei Daten.
 */
export async function POST(req: Request) {
  const sk = serviceKey();
  if (!sk) return err("Ist noch nicht eingerichtet.", 503);
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  const user = await currentUser(req);
  if (!user) return err("Bitte neu anmelden.", 401);
  if (limited(user.id)) return err("Zu viele Versuche. Bitte in ein paar Minuten nochmal.", 429);

  const ok = await serviceRpc<boolean>("flash_can_discard", { p_user: user.id });
  if (ok === undefined) return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
  if (ok !== true) return err("Dieser Account kann nicht mehr gelöscht werden. Melde dich einfach ab.", 409);
  try {
    const res = await fetch(`${publicSupabaseUrl()}/auth/v1/admin/users/${encodeURIComponent(user.id)}`, {
      method: "DELETE",
      headers: { apikey: sk, Authorization: `Bearer ${sk}` },
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) {
      console.error("[account] Löschen fehlgeschlagen", res.status);
      return err("Hat nicht geklappt. Bitte später nochmal versuchen.", 502);
    }
  } catch {
    return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
  }
  return NextResponse.json({ ok: true });
}
