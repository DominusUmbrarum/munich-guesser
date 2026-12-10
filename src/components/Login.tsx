"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { supabase, usernameToEmail } from "@/lib/supabase";
import { checkLoginId, checkNewPassword, checkNewUsername, normalizeUsername, PASSWORD_MAX, USERNAME_MAX } from "@/lib/validate";
import { Atmosphere } from "./Atmosphere";
import { ThemeButton } from "./DesignControls";
import { Button, DotNumber } from "./ui";
import { setDesign } from "@/lib/design";

export function Logo({ small }: { small?: boolean }) {
  return (
    <div className={`select-none leading-[0.9] tracking-tight ${small ? "flex shrink-0 items-baseline gap-1.5 whitespace-nowrap text-lg sm:gap-2 sm:text-xl" : "text-6xl sm:text-7xl"}`}>
      <span className="font-light text-ink">e-ship</span>
      {!small && <br />}
      <span className={`font-light text-ink/45 ${small ? "" : "text-4xl sm:text-5xl"}`}>lernkarten</span>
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
    <main className="flex min-h-dvh flex-col items-center justify-center gap-10 p-5">
      <Atmosphere />
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} className="flex w-full max-w-sm flex-col gap-8">
        <Logo />
        <div className="tile aura-rose flex items-end justify-between gap-3 p-6 pt-24">
          <p className="max-w-[9rem] text-sm leading-snug text-ink/80">Klausur am Mittwoch, 16. Dezember</p>
          <DotNumber text="16.12" pitch={7} />
        </div>
      </motion.div>
      <motion.form
        onSubmit={submit}
        noValidate
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
        className="glass w-full max-w-sm space-y-3 p-6"
      >
        {signup && <p className="px-1 pb-1 text-xl font-light tracking-tight">Neuen Account erstellen</p>}
        <input
          className="input"
          placeholder={signup ? "Username wählen" : "Username oder E-Mail"}
          aria-label="Username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={signup ? USERNAME_MAX : 254}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="input"
          type="password"
          placeholder={signup ? "Passwort wählen (mind. 6 Zeichen)" : "Passwort"}
          aria-label="Passwort"
          autoComplete={signup ? "new-password" : "current-password"}
          maxLength={PASSWORD_MAX}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {signup && (
          <input
            className="input"
            type="password"
            placeholder="Passwort wiederholen"
            aria-label="Passwort wiederholen"
            autoComplete="new-password"
            maxLength={PASSWORD_MAX}
            value={password2}
            onChange={(e) => setPassword2(e.target.value)}
          />
        )}
        {error && (
          <p role="alert" className="rounded-2xl bg-rose/15 px-4 py-2.5 text-sm text-rose-ink">
            {error}
          </p>
        )}
        <Button type="submit" size="lg" className="w-full justify-between" trailing disabled={busy}>
          {busy ? "Moment…" : signup ? "Account erstellen" : "Anmelden"}
        </Button>
        <button
          type="button"
          onClick={() => switchMode(signup ? "login" : "signup")}
          className="block w-full rounded-full py-1.5 text-center text-sm text-ink/70 underline-offset-4 transition hover:text-ink hover:underline"
        >
          {signup ? "Ich habe schon einen Account" : "Noch keinen Account? Hier registrieren"}
        </button>
        <p className="px-2 text-center text-xs leading-relaxed text-ink/45">
          {signup
            ? "Der Account gilt auch bei München Guessr. Dein Lernstand wird gespeichert und ist auf Handy und Laptop gleich."
            : "Gleicher Account wie bei München Guessr. Dein Lernstand wird gespeichert und ist auf Handy und Laptop gleich."}
        </p>
      </motion.form>
      <button onClick={() => setDesign("classic")} className="-mt-4 rounded-full px-3 py-1.5 text-sm text-ink/55 underline-offset-4 transition hover:text-ink hover:underline">
        Klassisches Design verwenden
      </button>
      <div className="fixed right-4 top-4 z-10">
        <ThemeButton />
      </div>
    </main>
  );
}
