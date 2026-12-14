"use client";
import { motion } from "framer-motion";
import { useAuthForm, type AuthMode } from "@/lib/useAuthForm";
import { AuthFields } from "../AuthFields";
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

export function Login({ mode, error, onRecovered }: { mode?: AuthMode; error?: string; onRecovered?: () => void } = {}) {
  const f = useAuthForm({ mode, error, onRecovered });

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-8 p-5">
      <CityBackdrop />
      <motion.div initial={{ y: -30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: "spring", damping: 14 }} className="text-center">
        <Logo />
        <p className="mt-3 text-lg font-bold text-isar-light">Klausur am 16.12. – wir rocken das.</p>
      </motion.div>
      <motion.form
        onSubmit={f.submit}
        noValidate
        initial={{ y: 30, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.15, type: "spring", damping: 16 }}
        className="cl-card w-full max-w-sm space-y-3 p-6"
      >
        <AuthFields
          f={f}
          skin={{
            input: "cl-input",
            title: "text-center font-display text-xl font-extrabold",
            error: "rounded-2xl bg-hit/10 px-3 py-2 text-sm font-bold text-hit",
            info: "rounded-2xl bg-isar/10 px-3 py-2 text-sm font-bold text-isar",
            link: "block w-full rounded-full py-1 text-center text-sm font-extrabold text-isar underline-offset-2 hover:underline",
            note: "text-center text-xs font-bold text-night/50",
            google: "flex w-full items-center justify-center gap-3 rounded-full border-2 border-night/15 bg-white px-4 py-2.5 text-sm font-extrabold text-night transition hover:bg-night/5 disabled:opacity-50",
          }}
          button={(label, disabled) => (
            <Button type="submit" className="w-full" disabled={disabled}>
              {label === "Anmelden" ? "Los geht's" : label}
            </Button>
          )}
        />
      </motion.form>
      <div className="w-full max-w-sm">
        <DesignSwitch />
      </div>
    </main>
  );
}
