"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { useDesign } from "@/lib/design";
import { api, supabase } from "@/lib/supabase";
import { checkEmail, EMAIL_MAX } from "@/lib/validate";
import { Atmosphere } from "./Atmosphere";
import { CityBackdrop } from "./classic/CityBackdrop";
import { Button as ClassicButton } from "./classic/ui";
import { Button } from "./ui";

/**
 * Alte Accounts ohne echte E-Mail (name@users.muenchen-guessr.app): einmalig eine echte Adresse nachtragen.
 * Nutzername, Konto und Lernstand bleiben gleich. „Später“ blendet den Hinweis für diese Browser-Sitzung aus.
 */
export function AddEmail({ username, pending, onSkip }: { username: string; pending: string | null; onSkip: () => void }) {
  const classic = useDesign().design === "classic";
  const [email, setEmail] = useState("");
  const [error, setError] = useState("");
  const [info, setInfo] = useState(pending ? `Wir haben dir einen Bestätigungslink an ${pending} geschickt. Klick ihn an, dann ist die Adresse eingetragen. Falsche Adresse? Gib einfach eine andere ein.` : "");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError("");
    const bad = checkEmail(email);
    if (bad) return setError(bad);
    setBusy(true);
    try {
      const r = await api<{ message: string }>("/api/account/email", { email: email.trim() });
      setInfo(r.message);
      setEmail("");
    } catch (x) {
      setError(x instanceof Error ? x.message : "Hat nicht geklappt.");
    } finally {
      setBusy(false);
    }
  };

  const s = classic
    ? { card: "cl-card", input: "cl-input", title: "text-center font-display text-xl font-extrabold", text: "text-sm font-bold text-night/70", error: "rounded-2xl bg-hit/10 px-3 py-2 text-sm font-bold text-hit", info: "rounded-2xl bg-isar/10 px-3 py-2 text-sm font-bold text-isar", link: "block w-full rounded-full py-1 text-center text-sm font-extrabold text-isar underline-offset-2 hover:underline" }
    : { card: "glass", input: "input", title: "px-1 text-xl font-light tracking-tight", text: "px-1 text-sm leading-relaxed text-ink/70", error: "rounded-2xl bg-rose/15 px-4 py-2.5 text-sm text-rose-ink", info: "rounded-2xl bg-ink/10 px-4 py-2.5 text-sm text-ink", link: "block w-full rounded-full py-1.5 text-center text-sm text-ink/70 underline-offset-4 transition hover:text-ink hover:underline" };
  const label = busy ? "Moment…" : "Bestätigungslink schicken";

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center p-5">
      {classic ? <CityBackdrop /> : <Atmosphere />}
      <motion.form onSubmit={submit} noValidate initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className={`${s.card} w-full max-w-sm space-y-3 p-6`}>
        <p className={s.title}>Echte E-Mail-Adresse eintragen</p>
        <p className={s.text}>
          Hallo {username}! Dein Account braucht ab jetzt eine echte E-Mail-Adresse, damit du dein Passwort zurücksetzen kannst. Dein Nutzername, dein Passwort und dein Lernstand bleiben gleich. Tipp: Trag deine Google-Adresse (Gmail) ein, dann kannst du dich danach auch mit „Mit Google anmelden“ einloggen.
        </p>
        <input
          className={s.input}
          type="email"
          inputMode="email"
          placeholder="E-Mail-Adresse"
          aria-label="E-Mail-Adresse"
          autoComplete="email"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          maxLength={EMAIL_MAX}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        {error && (
          <p role="alert" className={s.error}>
            {error}
          </p>
        )}
        {info && (
          <p role="status" className={s.info}>
            {info}
          </p>
        )}
        {classic ? (
          <ClassicButton type="submit" className="w-full" disabled={busy}>
            {label}
          </ClassicButton>
        ) : (
          <Button type="submit" size="lg" className="w-full justify-between" trailing disabled={busy}>
            {label}
          </Button>
        )}
        <button type="button" onClick={onSkip} className={s.link}>
          Später
        </button>
        <button type="button" onClick={() => supabase().auth.signOut()} className={s.link}>
          Abmelden
        </button>
      </motion.form>
    </main>
  );
}
