"use client";
import type { useVoiceInput } from "@/lib/speech/useVoiceInput";
import { Icon } from "./ui";

type Voice = ReturnType<typeof useVoiceInput>;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Runder Mikrofonknopf im Antwortfeld: erstes Tippen nimmt auf, zweites stoppt. */
export function MicButton({ voice, disabled, className = "" }: { voice: Voice; disabled?: boolean; className?: string }) {
  const { state, seconds, toggle } = voice;
  const rec = state === "recording";
  const busy = state === "transcribing";
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={disabled || busy}
      aria-label={rec ? "Aufnahme stoppen" : busy ? "Wird umgewandelt" : "Antwort einsprechen"}
      aria-pressed={rec}
      className={`relative flex h-10 select-none items-center justify-center gap-1.5 rounded-full text-sm font-medium transition active:scale-95 disabled:cursor-not-allowed ${
        rec ? "bg-rose px-3 text-white" : busy ? "w-10 bg-fg/[0.08] text-ink/60" : "w-10 bg-fg/[0.08] text-ink hover:bg-fg/[0.14] disabled:opacity-40"
      } ${className}`}
    >
      {rec && <span className="absolute inset-0 animate-ping rounded-full bg-rose/40" aria-hidden />}
      {busy ? (
        <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
      ) : (
        <Icon name={rec ? "stop" : "mic"} size={18} className="relative" />
      )}
      {rec && <span className="relative tabular-nums">{clock(seconds)}</span>}
    </button>
  );
}

/** Ladebalken beim ersten Laden, Status und Fehler unter dem Antwortfeld. */
export function VoiceStatus({ voice }: { voice: Voice }) {
  const { state, loadProgress, error } = voice;
  if (error) return <div className="rounded-3xl bg-rose/15 p-4 text-sm text-rose-ink">{error}</div>;
  if (loadProgress !== null && state !== "idle")
    return (
      <div className="px-2 text-xs text-ink/60">
        <div className="mb-1 flex justify-between">
          <span>Spracherkennung wird geladen (nur beim ersten Mal) …</span>
          <span className="tabular-nums">{Math.round(loadProgress)} %</span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-fg/10">
          <div className="h-full rounded-full bg-cobalt transition-[width]" style={{ width: `${loadProgress}%` }} />
        </div>
      </div>
    );
  if (state === "transcribing") return <p className="animate-pulse px-2 text-xs text-ink/60">Wird umgewandelt …</p>;
  return null;
}
