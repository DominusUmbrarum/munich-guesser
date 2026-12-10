import { NextResponse } from "next/server";
import { publicSupabaseUrl } from "@/lib/config";
import { checkNewPassword, checkNewUsername, normalizeUsername } from "@/lib/validate";

export const runtime = "nodejs";
export const maxDuration = 15;

const err = (message: string, status: number, code?: string) => NextResponse.json({ error: message, code }, { status });

// Begrenzung pro IP (best effort, pro Server-Instanz)
const LIMIT = 8;
const WINDOW_MS = 10 * 60_000;
const hits = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  if (recent.length >= LIMIT) {
    hits.set(ip, recent);
    return true;
  }
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) for (const [k, v] of hits) if (v.every((t) => now - t >= WINDOW_MS)) hits.delete(k);
  return false;
}

function sameOrigin(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === (req.headers.get("x-forwarded-host") ?? req.headers.get("host"));
  } catch {
    return false;
  }
}

/**
 * Registrierung über den Admin-Zugang. Die normale Supabase-Registrierung lehnt die Fake-Mailadresse
 * (username@users.muenchen-guessr.app) als ungültig ab; createUser mit email_confirm prüft die Domain nicht.
 */
export async function POST(req: Request) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!serviceKey) return err("Registrierung ist noch nicht eingerichtet (SUPABASE_SERVICE_ROLE_KEY fehlt in Vercel).", 503, "not_configured");
  if (!sameOrigin(req)) return err("Nicht erlaubt.", 403);
  if (Number(req.headers.get("content-length") ?? 0) > 2_000) return err("Anfrage zu groß.", 413);

  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) return err("Zu viele Versuche. Bitte kurz warten.", 429, "rate_limit");

  const body = (await req.json().catch(() => null)) as { username?: unknown; password?: unknown } | null;
  const rawName = typeof body?.username === "string" ? body.username : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const bad = checkNewUsername(rawName) ?? checkNewPassword(password);
  if (bad) return err(bad, 400, "invalid_input");

  const username = normalizeUsername(rawName);
  const domain = process.env.NEXT_PUBLIC_USERNAME_EMAIL_DOMAIN || "users.muenchen-guessr.app";

  let res: Response;
  try {
    res = await fetch(`${publicSupabaseUrl()}/auth/v1/admin/users`, {
      method: "POST",
      headers: { Authorization: `Bearer ${serviceKey}`, apikey: serviceKey, "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `${username}@${domain}`,
        password,
        email_confirm: true,
        user_metadata: { app: "muenchen-guessr", username },
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    return err("Server nicht erreichbar. Bitte später nochmal versuchen.", 502);
  }

  if (res.ok) return NextResponse.json({ ok: true });
  const detail = (await res.json().catch(() => null)) as { error_code?: string; msg?: string; message?: string } | null;
  const code = detail?.error_code;
  if (code === "email_exists" || code === "user_already_exists") return err("Diesen Username gibt es schon. Such dir einen anderen aus oder melde dich an.", 409, "exists");
  if (code === "weak_password") return err("Das Passwort wurde abgelehnt. Bitte ein anderes wählen.", 422, "weak_password");
  console.error("signup failed", res.status, code, detail?.msg ?? detail?.message);
  return err("Registrierung hat nicht geklappt. Bitte später nochmal versuchen.", 502, code);
}
