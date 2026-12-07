"use client";
import { motion } from "framer-motion";
import { useState } from "react";
import { supabase, usernameToEmail } from "@/lib/supabase";
import { CityBackdrop } from "./CityBackdrop";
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
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const id = name.trim();
    if (!id || !password) return setError("Bitte Username und Passwort eingeben.");
    setBusy(true);
    const email = id.includes("@") ? id : usernameToEmail(id);
    const { error } = await supabase().auth.signInWithPassword({ email, password });
    setBusy(false);
    if (error) setError("Username oder Passwort stimmt nicht.");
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
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.15, type: "spring", damping: 16 }}
        className="card w-full max-w-sm space-y-3 p-6"
      >
        <input
          className="input"
          placeholder="Username oder E-Mail"
          autoComplete="username"
          autoCapitalize="none"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          className="input"
          type="password"
          placeholder="Passwort"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <p className="rounded-2xl bg-hit/10 px-3 py-2 text-sm font-bold text-hit">{error}</p>}
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Moment…" : "Los geht's"}
        </Button>
        <p className="text-center text-xs font-bold text-night/50">
          Gleicher Account wie bei München Guessr. Dein Lernstand wird gespeichert und ist auf Handy und Laptop gleich.
        </p>
      </motion.form>
    </main>
  );
}
