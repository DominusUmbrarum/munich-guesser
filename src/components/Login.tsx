"use client";
import { motion } from "framer-motion";
import { useAuthForm, type AuthMode } from "@/lib/useAuthForm";
import { AuthFields } from "./AuthFields";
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

export function Login({ mode, error, onRecovered }: { mode?: AuthMode; error?: string; onRecovered?: () => void } = {}) {
  const f = useAuthForm({ mode, error, onRecovered });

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
        onSubmit={f.submit}
        noValidate
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.8, ease: [0.2, 0.8, 0.2, 1] }}
        className="glass w-full max-w-sm space-y-3 p-6"
      >
        <AuthFields
          f={f}
          skin={{
            input: "input",
            title: "px-1 pb-1 text-xl font-light tracking-tight",
            error: "rounded-2xl bg-rose/15 px-4 py-2.5 text-sm text-rose-ink",
            info: "rounded-2xl bg-ink/10 px-4 py-2.5 text-sm text-ink",
            link: "block w-full rounded-full py-1.5 text-center text-sm text-ink/70 underline-offset-4 transition hover:text-ink hover:underline",
            note: "px-2 text-center text-xs leading-relaxed text-ink/45",
            google: "flex w-full items-center justify-center gap-3 rounded-full border border-ink/15 bg-ink/5 px-4 py-3 text-sm text-ink transition hover:bg-ink/10 disabled:opacity-50",
          }}
          button={(label, disabled) => (
            <Button type="submit" size="lg" className="w-full justify-between" trailing disabled={disabled}>
              {label}
            </Button>
          )}
        />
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
