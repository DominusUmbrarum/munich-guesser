"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { supabase, usernameToEmail } from "@/lib/supabase";
import { checkLoginId, checkNewPassword, checkNewUsername, normalizeUsername, PASSWORD_MAX, USERNAME_MAX } from "@/lib/validate";
import { CityBackdrop } from "./CityBackdrop";
import { DesignSwitch } from "./DesignSwitch";
import { Button } from "./ui";

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={`select-none font-display font-extrabold leading-[0.85] ${small ? "text-2xl" : "text-6xl sm:text-7xl"}`}>
      <span className="text-white">E-Ship</span>
      {small ? " " : <br />}
      <span className="text-brezn">Lernkarten</span>
      <motion.span className="ml-2 inline-block" animate={{ rotate: [0, -12, 12, 0] }} transition={{ repeat: Infinity, duration: 2.4 }}>
        🚀
      </motion.span>
    </div>
  );
}

export function Login() {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [fails, setFails] = useState(0);
  const [lockUntil, setLockUntil] = useState(0);
  const signup = mode === "signup";

  const switchMode = (m: "login" | "signup") => {
    setMode(m);
    setError("");
    setPassword("");
    setPassword2("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (busy) return;
    const wait = Math.ceil((lockUntil - Date.now()) / 1000);
    if (wait > 0) return setError(`Zu viele Versuche. Bitte ${wait} s warten.`);
    const id = name.trim();

    if (signup) {
      const bad = checkNewUsername(id) ?? checkNewPassword(password);
      if (bad) return setError(bad);
      if (password !== password2) return setError("Die beiden Passwörter sind nicht gleich.");
      setBusy(true);
      const username = normalizeUsername(id);
      let res: Response;
      try {
        res = await fetch("/api/signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ username, password }),
          cache: "no-store",
        });
      } catch {
        setBusy(false);
        return setError("Keine Verbindung. Bitte später nochmal versuchen.");
      }
      const json = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setBusy(false);
        return setError(json.error ?? "Registrierung hat nicht geklappt. Bitte später nochmal versuchen.");
      }
      // Account existiert, jetzt direkt einloggen
      const { error } = await supabase().auth.signInWithPassword({ email: usernameToEmail(username), password });
      setBusy(false);
      if (error) {
        setPassword("");
        setPassword2("");
        setMode("login");
        return setError("Account erstellt. Bitte jetzt mit Username und Passwort anmelden.");
      }
      return; // eingeloggt, die Seite wechselt automatisch
    }

    if (!id || !password) return setError("Bitte Username und Passwort eingeben.");
    if (!checkLoginId(id) || password.length > PASSWORD_MAX) return setError("Username oder Passwort stimmt nicht.");
    setBusy(true);
    const email = id.includes("@") ? id : usernameToEmail(normalizeUsername(id));
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) {
      const n = fails + 1;
      setFails(n);
      // Ab dem 5. Fehlversuch kurze Sperre im Browser (die eigentliche Begrenzung macht Supabase serverseitig).
      if (n >= 5) setLockUntil(Date.now() + Math.min(60, (n - 4) * 10) * 1000);
      setError("Username oder Passwort stimmt nicht.");
    } else {
      setFails(0);
    }
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 p-5">
      <CityBackdrop />
      <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", damping: 14 }} className="text-center">
        <Logo />
        <p className="mt-3 text-lg font-bold text-isar-light">Klausur am 16.12. – wir rocken das.</p>
      </motion.div>
      <motion.form
        onSubmit={submit}
        noValidate
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.15, type: "spring", damping: 16 }}
        className="cl-card w-full max-w-sm space-y-3 p-6"
      >
        {signup && <p className="text-center font-display text-xl font-extrabold">Neuen Account erstellen</p>}
        <input
          className="cl-input"
          placeholder={signup ? "Username wählen" : "Username oder E-Mail"}
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={signup ? USERNAME_MAX : 254}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="cl-input"
          type="password"
          placeholder={signup ? "Passwort wählen (mind. 6 Zeichen)" : "Passwort"}
          autoComplete={signup ? "new-password" : "current-password"}
          maxLength={PASSWORD_MAX}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {signup && (
          <input
            className="cl-input"
            type="password"
            placeholder="Passwort wiederholen"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            value={password2}
            onChange={(e) => setPassword2(e.target.value)}
          />
        )}
        {error && (
          <p role="alert" className="rounded-2xl bg-hit/10 px-3 py-2 text-sm font-bold text-hit">
            {error}
          </p>
        )}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Moment…" : signup ? "Account erstellen" : "Los geht's"}
        </Button>
        <button
          type="button"
          onClick={() => switchMode(signup ? "login" : "signup")}
          className="block w-full rounded-full py-1 text-center text-sm font-extrabold text-isar underline-offset-2 hover:underline"
        >
          {signup ? "Ich habe schon einen Account → Anmelden" : "Noch keinen Account? Hier registrieren"}
        </button>
        <p className="text-center text-xs font-bold text-night/50">
          {signup
            ? "Der Account gilt auch bei München Guessr. Dein Lernstand wird gespeichert und ist auf Handy und Laptop gleich."
            : "Gleicher Account wie bei München Guessr. Dein Lernstand wird gespeichert und ist auf Handy und Laptop gleich."}
        </p>
      </motion.form>
      <div className="w-full max-w-sm">
        <DesignSwitch />
      </div>
    </main>
  );
}
