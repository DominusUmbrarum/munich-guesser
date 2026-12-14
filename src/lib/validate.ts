// Eingabeprüfung für Registrierung und Login. Reine Funktionen, damit sie testbar sind (Browser und Server).

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 10;
export const PASSWORD_MAX = 72; // bcrypt (Supabase) schneidet danach ab
export const EMAIL_MAX = 254;
/** Fake-Adressen der alten München-Guessr-Accounts (können keine Mails empfangen). */
export const LEGACY_DOMAIN = "users.muenchen-guessr.app";
export const isLegacyEmail = (email: string | null | undefined) => !!email && email.toLowerCase().endsWith(`@${LEGACY_DOMAIN}`);

/** Neue Nutzernamen: 3–20 Zeichen, nur Buchstaben, Ziffern, Unterstrich und Punkt (passt zur Datenbank-Regel). */
const NEW_USERNAME_RE = /^[A-Za-z0-9_.]{3,20}$/;
/** Login: alte München-Guessr-Namen dürfen zusätzlich einen Bindestrich enthalten. */
const LOGIN_USERNAME_RE = /^[a-z0-9][a-z0-9._-]*$/;
const EMAIL_RE = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]{1,64}@[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+$/;

export function normalizeUsername(raw: string): string {
  return raw.normalize("NFKC").trim().toLowerCase();
}

/** Nutzername so, wie er gespeichert wird (Schreibweise bleibt, Leerzeichen am Rand weg). */
export function cleanUsername(raw: string): string {
  return raw.normalize("NFKC").trim();
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Fehlertext oder null, wenn der Nutzername für eine Registrierung okay ist. */
export function checkNewUsername(raw: string): string | null {
  const u = cleanUsername(raw);
  if (u.length < USERNAME_MIN || u.length > USERNAME_MAX) return `Nutzername: ${USERNAME_MIN}–${USERNAME_MAX} Zeichen.`;
  if (!NEW_USERNAME_RE.test(u)) return "Nutzername: nur Buchstaben (a–z), Zahlen, Unterstrich und Punkt.";
  return null;
}

export function checkEmail(raw: string): string | null {
  const e = normalizeEmail(raw);
  if (!e || e.length > EMAIL_MAX || !EMAIL_RE.test(e)) return "Bitte eine gültige E-Mail-Adresse eingeben.";
  if (isLegacyEmail(e)) return "Bitte eine echte E-Mail-Adresse eingeben.";
  return null;
}

export const PASSWORD_RULE = `mind. ${PASSWORD_MIN} Zeichen, mit Buchstaben und Zahlen oder Sonderzeichen`;
const COMMON_PASSWORDS = ["passwort", "password", "qwertz", "qwerty", "asdf", "hallo", "lernkarten", "eship", "e-ship", "abcdef", "123456", "iloveyou", "letmein", "welcome", "willkommen", "geheim", "admin"];

/**
 * Sicheres Passwort: mindestens 10 Zeichen, Buchstaben plus Zahlen oder Sonderzeichen, nicht nur
 * wenige verschiedene Zeichen, kein bekanntes Allerweltspasswort und nicht Nutzername/E-Mail.
 * avoid: Nutzername und/oder E-Mail-Adresse der Person.
 */
export function checkNewPassword(pw: string, avoid: string[] = []): string | null {
  if (pw.length < PASSWORD_MIN) return `Passwort: mindestens ${PASSWORD_MIN} Zeichen.`;
  if (pw.length > PASSWORD_MAX) return `Passwort: höchstens ${PASSWORD_MAX} Zeichen.`;
  if (!/\p{L}/u.test(pw) || !/[^\p{L}]/u.test(pw)) return "Passwort: bitte Buchstaben und Zahlen oder Sonderzeichen mischen.";
  if (new Set(pw.toLowerCase()).size < 5) return "Dieses Passwort ist zu einfach. Bitte mehr verschiedene Zeichen verwenden.";
  const lower = pw.toLowerCase();
  if (COMMON_PASSWORDS.some((c) => lower.replace(/[^a-z-]/g, "") === c || lower.startsWith(c))) return "Dieses Passwort ist zu leicht zu erraten. Bitte ein anderes wählen.";
  for (const a of avoid) {
    const part = a.trim().toLowerCase().split("@")[0];
    if (part.length >= 3 && lower.includes(part)) return "Das Passwort darf nicht deinen Nutzernamen oder deine E-Mail-Adresse enthalten.";
  }
  return null;
}

/** Login: Nutzername oder E-Mail, mit sinnvollen Längengrenzen, damit keine riesigen Eingaben verschickt werden. */
export function checkLoginId(raw: string): boolean {
  const id = raw.trim();
  if (!id || id.length > EMAIL_MAX) return false;
  return id.includes("@") ? EMAIL_RE.test(id) : LOGIN_USERNAME_RE.test(normalizeUsername(id)) && id.length <= USERNAME_MAX;
}
