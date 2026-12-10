// Eingabeprüfung für Registrierung und Login. Reine Funktionen, damit sie testbar sind.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 72; // bcrypt (Supabase) schneidet danach ab

/** Erlaubt: Kleinbuchstaben, Ziffern, Punkt, Unterstrich, Bindestrich. Passt zu den München-Guessr-Accounts. */
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]*$/;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,255}$/;

export function normalizeUsername(raw: string): string {
  return raw.normalize("NFKC").trim().toLowerCase();
}

/** Fehlertext oder null, wenn der Username für eine Registrierung okay ist. */
export function checkNewUsername(raw: string): string | null {
  const u = normalizeUsername(raw);
  if (u.length < USERNAME_MIN || u.length > USERNAME_MAX) return `Username: ${USERNAME_MIN}–${USERNAME_MAX} Zeichen.`;
  if (!USERNAME_RE.test(u)) return "Username: nur Buchstaben a–z, Ziffern, Punkt, Unterstrich und Bindestrich.";
  return null;
}

export function checkNewPassword(pw: string): string | null {
  if (pw.length < PASSWORD_MIN) return `Passwort: mindestens ${PASSWORD_MIN} Zeichen.`;
  if (pw.length > PASSWORD_MAX) return `Passwort: höchstens ${PASSWORD_MAX} Zeichen.`;
  return null;
}

/** Login: Username oder E-Mail, mit sinnvollen Längengrenzen, damit keine riesigen Eingaben verschickt werden. */
export function checkLoginId(raw: string): boolean {
  const id = raw.trim();
  if (!id || id.length > 254) return false;
  return id.includes("@") ? EMAIL_RE.test(id) : USERNAME_RE.test(normalizeUsername(id)) && id.length <= USERNAME_MAX;
}
