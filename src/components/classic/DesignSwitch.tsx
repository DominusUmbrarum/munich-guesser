"use client";
import { setDesign } from "@/lib/design";

/** Zurück zum neuen Design (nur im klassischen Design sichtbar). */
export function DesignSwitch({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <button
      onClick={() => setDesign("aura")}
      className={`mt-3 flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] ${
        tone === "dark" ? "border-white/10 bg-white/5 hover:bg-white/10" : "border-isar-pale bg-white text-night hover:bg-isar-pale/60"
      }`}
    >
      <span className="text-2xl">🎨</span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-extrabold leading-tight">Design</span>
        <span className={`block text-xs font-bold ${tone === "dark" ? "text-white/60" : "text-night/60"}`}>Klassisch. Tippen für das neue Design (Aura, mit hellem Modus).</span>
      </span>
    </button>
  );
}
