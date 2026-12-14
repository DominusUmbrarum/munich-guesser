"use client";
// Gemeinsame Logik für Anmelden, Registrieren, Passwort vergessen und neues Passwort (beide Designs).
import { useState } from "react";
import { supabase } from "./supabase";
import { checkEmail, checkLoginId, checkNewPassword, checkNewUsername, PASSWORD_MAX } from "./validate";

export type AuthMode = "login" | "signup" | "forgot" | "recovery";

async function post(path: string, body: unknown): Promise<{ ok: boolean; json: Record<string, unknown> }> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), cache: "no-store" });
  return { ok: res.ok, json: ((await res.json().catch(() => ({}))) ?? {}) as Record<string, unknown> };
}

export function useAuthForm(initial: { mode?: AuthMode; error?: string; onRecovered?: () => void } = {}) {
  const [mode, setModeState] = useState<AuthMode>(initial.mode ?? "login");
  const [id, setId] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState(initial.error ?? "");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);

  const setMode = (m: AuthMode) => {
    setModeState(m);
    setError("");
    setInfo("");
    setPassword("");
    setPassword2("");
  };

  const fail = (msg: string) => {
    setBusy(false);
    setError(msg);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    setInfo("");
    try {
      if (mode === "login") {
        if (!id.trim() || !password) return setError("Bitte E-Mail/Nutzername und Passwort eingeben.");
        if (!checkLoginId(id) || password.length > PASSWORD_MAX) return setError("E-Mail/Nutzername oder Passwort stimmt nicht.");
        setBusy(true);
        const r = await post("/api/login", { id: id.trim(), password });
        if (!r.ok) return fail(String(r.json.error ?? "Anmeldung hat nicht geklappt."));
        const { error } = await supabase().auth.setSession({ access_token: String(r.json.access_token), refresh_token: String(r.json.refresh_token) });
        if (error) return fail("Anmeldung hat nicht geklappt. Bitte nochmal versuchen.");
        setBusy(false);
        return; // eingeloggt, die Seite wechselt automatisch
      }
      if (mode === "signup") {
        const bad = checkEmail(email) ?? checkNewUsername(username) ?? checkNewPassword(password, [username, email]);
        if (bad) return setError(bad);
        if (password !== password2) return setError("Die beiden Passwörter sind nicht gleich.");
        setBusy(true);
        const r = await post("/api/signup", { email: email.trim(), username: username.trim(), password });
        if (!r.ok) return fail(String(r.json.error ?? "Registrierung hat nicht geklappt."));
        setBusy(false);
        setMode("login");
        setId(email.trim());
        return setInfo(String(r.json.message ?? "Bitte bestätige deine E-Mail-Adresse über den Link in der Mail."));
      }
      if (mode === "forgot") {
        if (!checkLoginId(id)) return setError("Bitte deine E-Mail-Adresse oder deinen Nutzernamen eingeben.");
        setBusy(true);
        const r = await post("/api/reset", { id: id.trim() });
        if (!r.ok) return fail(String(r.json.error ?? "Hat nicht geklappt. Bitte später nochmal versuchen."));
        setBusy(false);
        return setInfo(String(r.json.message ?? "Wir haben dir einen Link geschickt."));
      }
      // recovery: neues Passwort setzen (der Link aus der Mail hat schon eingeloggt)
      const bad = checkNewPassword(password);
      if (bad) return setError(bad);
      if (password !== password2) return setError("Die beiden Passwörter sind nicht gleich.");
      setBusy(true);
      const { error } = await supabase().auth.updateUser({ password });
      if (error) return fail(error.code === "same_password" ? "Bitte ein anderes Passwort als das alte wählen." : error.code === "weak_password" ? "Dieses Passwort ist zu unsicher. Bitte ein anderes wählen." : "Das hat nicht geklappt. Fordere bitte einen neuen Link an.");
      setBusy(false);
      initial.onRecovered?.();
    } catch {
      fail("Keine Verbindung. Bitte später nochmal versuchen.");
    }
  };

  /** Anmelden mit Google: Weiterleitung zu Google, danach zurück auf diese Seite (Supabase verknüpft gleiche bestätigte E-Mail-Adressen automatisch). */
  const google = async () => {
    if (busy) return;
    setError("");
    setInfo("");
    setBusy(true);
    const { error } = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin + "/" } });
    if (error) fail("Anmelden mit Google geht gerade nicht. Bitte später nochmal versuchen.");
  };

  return { mode, setMode, google, id, setId, email, setEmail, username, setUsername, password, setPassword, password2, setPassword2, error, info, busy, submit };
}

export const AUTH_TITLE: Record<AuthMode, string | null> = {
  login: null,
  signup: "Neuen Account erstellen",
  forgot: "Passwort vergessen",
  recovery: "Neues Passwort festlegen",
};

export const AUTH_BUTTON: Record<AuthMode, string> = {
  login: "Anmelden",
  signup: "Account erstellen",
  forgot: "Link schicken",
  recovery: "Passwort speichern",
};
