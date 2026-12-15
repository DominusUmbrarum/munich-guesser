"use client";
import type { Session } from "@supabase/supabase-js";
import { SESSION_COOKIE } from "@/lib/pencil/access";

// Die Anmeldung liegt im localStorage (supabase-js). Damit der Server bei einem normalen Seitenaufruf
// (z. B. /pencil-test) weiß, wer eingeloggt ist, spiegeln wir das Access-Token in ein kurzlebiges Cookie.
// Die API-Routen lesen weiter nur den Authorization-Header, das Cookie ändert dort nichts.

export function readSessionCookie(): string | null {
  const m = document.cookie.match(new RegExp(`(?:^|; )${SESSION_COOKIE}=([^;]*)`));
  return m ? decodeURIComponent(m[1]) : null;
}

/** Cookie setzen (läuft mit dem Token ab) bzw. löschen, wenn niemand angemeldet ist. */
export function writeSessionCookie(session: Session | null): void {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  const token = session?.access_token;
  const left = session?.expires_at ? Math.floor(session.expires_at - Date.now() / 1000) : 0;
  if (!token || left <= 0) {
    if (readSessionCookie() !== null) document.cookie = `${SESSION_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    return;
  }
  if (readSessionCookie() === token) return;
  document.cookie = `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${left}; SameSite=Lax${secure}`;
}

/** Läuft das Token im Cookie in den nächsten Sekunden ab (oder fehlt es)? */
export function sessionCookieStale(skewSec = 30): boolean {
  const t = readSessionCookie();
  if (!t) return true;
  try {
    const payload = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) as { exp?: number };
    return typeof payload.exp !== "number" || payload.exp - skewSec < Date.now() / 1000;
  } catch {
    return true;
  }
}
