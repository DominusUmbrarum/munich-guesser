// Wer darf die versteckte Testseite /pencil-test öffnen? Bewusst ohne Server-Importe, damit es testbar bleibt.

/** Name des Cookies, in dem der Browser das aktuelle Supabase-Access-Token mitschickt (gesetzt von SessionCookieSync). */
export const SESSION_COOKIE = "eship-at";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Die erlaubte Nutzer-ID aus der Umgebungsvariable, oder null (fehlt / kein gültiges UUID-Format = niemand hat Zugriff). */
export function allowedPencilUser(env: string | undefined): string | null {
  const v = (env ?? "").trim().replace(/^["']+|["']+$/g, "").trim();
  return UUID.test(v) ? v.toLowerCase() : null;
}

/**
 * true nur, wenn die Variable gesetzt ist und das Token bei Supabase zu genau diesem Account gehört.
 * `verify` prüft das Token (Signatur, Ablauf, bestätigte E-Mail) und liefert die Nutzer-ID oder null.
 */
export async function mayOpenPencilTest(
  env: string | undefined,
  token: string | undefined,
  verify: (token: string) => Promise<string | null>,
): Promise<boolean> {
  const allowed = allowedPencilUser(env);
  if (!allowed || !token) return false;
  const id = await verify(token);
  return typeof id === "string" && id.toLowerCase() === allowed;
}
