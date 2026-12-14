"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { api, supabase } from "@/lib/supabase";
import { checkNewPassword, checkNewUsername, PASSWORD_MAX, PASSWORD_RULE, USERNAME_MAX } from "@/lib/validate";
import { Atmosphere } from "./Atmosphere";
import { Button } from "./ui";

/**
 * Accounts ohne Nutzernamen (z. B. erste Anmeldung mit Google) vervollständigen einmalig ihre Daten:
 * Nutzername und – wenn sie noch kein Passwort haben (needsPassword, nur Google) – ein sicheres Passwort.
 * canDiscard: frisch mit Google angelegt und noch leer → darf wieder verworfen werden,
 * falls die Person eigentlich schon einen alten Account mit Nutzername hat.
 */
export function ChooseUsername({ email, needsPassword, canDiscard, onDone }: { email: string; needsPassword: boolean; canDiscard: boolean; onDone: (username: string) => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [hasOld, setHasOld] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    const bad = checkNewUsername(username) ?? (needsPassword ? checkNewPassword(password, [username, email]) : null);
    if (bad) return setError(bad);
    if (needsPassword && password !== password2) return setError("Die beiden Passwörter sind nicht gleich.");
    setBusy(true);
    try {
      const r = await api<{ username: string }>("/api/account/username", needsPassword ? { username: username.trim(), password } : { username: username.trim() });
      onDone(r.username);
    } catch (x) {
      setError(x instanceof Error ? x.message : "Hat nicht geklappt.");
      setBusy(false);
    }
  };

  const discard = async () => {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await api("/api/account/discard", {});
    } catch (x) {
      setError(x instanceof Error ? x.message : "Hat nicht geklappt.");
      setBusy(false);
      return;
    }
    await supabase().auth.signOut({ scope: "local" });
  };

  const s = { card: "glass", input: "input", title: "px-1 text-xl font-light tracking-tight", text: "px-1 text-sm leading-relaxed text-ink/70", box: "space-y-2 rounded-2xl bg-ink/10 p-4 text-sm leading-relaxed text-ink", error: "rounded-2xl bg-rose/15 px-4 py-2.5 text-sm text-rose-ink", link: "block w-full rounded-full py-1.5 text-center text-sm text-ink/70 underline-offset-4 transition hover:text-ink hover:underline" };
  const label = busy ? "Moment…" : needsPassword ? "Account fertigstellen" : "Nutzername speichern";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-5">
      <Atmosphere />
      <motion.form onSubmit={submit} noValidate initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={`${s.card} w-full max-w-sm space-y-3 p-6`}>
        <p className={s.title}>{needsPassword ? "Account fertigstellen" : "Nutzernamen wählen"}</p>
        <p className={s.text}>
          Du bist angemeldet{email ? ` als ${email}` : ""}. Wähle noch einen Nutzernamen (3–20 Zeichen, nur Buchstaben, Zahlen, _ und Punkt). Er steht in der Bestenliste und lässt sich später nicht ändern.
          {needsPassword && ` Dazu ein Passwort (${PASSWORD_RULE}), damit du dich auch ohne Google mit E-Mail oder Nutzername anmelden kannst.`}
        </p>
        <input
          className={s.input}
          placeholder="Nutzername"
          aria-label="Nutzername"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={USERNAME_MAX}
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
        {needsPassword && (
          <>
            <input className={s.input} type="password" placeholder="Neues Passwort" aria-label="Neues Passwort" autoComplete="new-password" maxLength={PASSWORD_MAX} value={password} onChange={(e) => setPassword(e.target.value)} />
            <input className={s.input} type="password" placeholder="Passwort wiederholen" aria-label="Passwort wiederholen" autoComplete="new-password" maxLength={PASSWORD_MAX} value={password2} onChange={(e) => setPassword2(e.target.value)} />
          </>
        )}
        {error && (
          <p role="alert" className={s.error}>
            {error}
          </p>
        )}
                  <Button type="submit" size="lg" className="w-full justify-between" trailing disabled={busy}>
            {label}
          </Button>
        {canDiscard && !hasOld && (
          <button type="button" onClick={() => setHasOld(true)} className={s.link}>
            Ich habe schon einen Account mit Nutzername
          </button>
        )}
        {canDiscard && hasOld && (
          <div className={s.box}>
            <p>Dann lösch diesen gerade neu angelegten, leeren Google-Account wieder. Danach meldest du dich mit deinem Nutzernamen an und trägst deine Google-Adresse als E-Mail ein. Ab dann klappt „Mit Google anmelden“ mit deinem alten Lernstand.</p>
            <button type="button" onClick={discard} disabled={busy} className={s.link}>
              Neuen Google-Account löschen und abmelden
            </button>
          </div>
        )}
        <button type="button" onClick={() => supabase().auth.signOut()} className={s.link}>
          Abmelden
        </button>
      </motion.form>
    </main>
  );
}
