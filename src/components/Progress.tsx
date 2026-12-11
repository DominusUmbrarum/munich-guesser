"use client";
import { useMemo } from "react";
import type { QStat } from "@/lib/questions";
import { overallProgress, planLine } from "@/lib/progress";
import type { CardState } from "@/lib/srs";
import type { Daily } from "@/lib/store";
import { Ring as ClassicRing } from "./classic/ui";
import { ProgressCharts } from "./ProgressCharts";
import { Ring } from "./ui";

type Part = { n: number; label: string; dot: string };

/** Gestapelter Balken mit Legende. */
function Stack({ parts, total, track }: { parts: Part[]; total: number; track: string }) {
  return (
    <div>
      <div className={`flex h-2 gap-px overflow-hidden rounded-full ${track}`} role="img" aria-label={parts.map((p) => `${p.n} ${p.label}`).join(", ")}>
        {parts.map((p) => (
          <div key={p.label} className={`h-full transition-[width] duration-500 ${p.dot}`} style={{ width: `${total ? (p.n / total) * 100 : 0}%` }} />
        ))}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${p.dot}`} />
            <span className="tabular-nums">{p.n}</span>
            <span className="opacity-60">{p.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Gesamtfortschritt: Ring, Karten, Prüfungsfragen und Stand gegenüber dem Lernplan. `classic` wählt die Optik des ursprünglichen Designs. */
export function Progress({
  states,
  quiz,
  daily,
  today,
  classic = false,
  onCram,
  className = "",
}: {
  states: Record<string, CardState>;
  quiz: Record<string, QStat>;
  daily: Record<string, Daily>;
  today: string;
  classic?: boolean;
  /** Extra-Runde mit diesen Karten starten (aus den Diagrammen) */
  onCram?: (title: string, ids: string[]) => void;
  className?: string;
}) {
  const p = useMemo(() => overallProgress(states, quiz, daily, today), [states, quiz, daily, today]);
  const plan = planLine(p.plan);

  const t = classic
    ? {
        box: "cl-glass p-5",
        h2: "font-display text-2xl font-extrabold",
        muted: "text-white/60 font-bold",
        track: "bg-white/10",
        solid: "bg-wiesn",
        learn: "bg-brezn",
        fresh: "bg-white/25",
        wrong: "bg-hit",
        ok: "bg-wiesn/20 text-wiesn",
        warn: "bg-brezn/20 text-brezn",
        sub: "font-display text-lg font-extrabold",
      }
    : {
        box: "glass p-5 sm:p-6",
        h2: "text-xl font-light",
        muted: "text-ink/60",
        track: "bg-fg/10",
        solid: "bg-sage",
        learn: "bg-cobalt",
        fresh: "bg-fg/20",
        wrong: "bg-rose",
        ok: "bg-sage/20 text-sage-ink",
        warn: "bg-marker/20 text-marker-ink",
        sub: "text-base",
      };

  const RingView = classic ? ClassicRing : Ring;

  return (
    <section className={`${t.box} ${className}`} aria-label="Gesamtfortschritt">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className={t.h2}>{classic ? "🚀 Gesamtfortschritt" : "Gesamtfortschritt"}</h2>
        <span className={`rounded-full px-3 py-1 text-sm ${plan.tone === "ok" ? t.ok : t.warn}`}>{plan.text}</span>
      </div>

      <div className="mt-5 grid items-center gap-6 lg:grid-cols-[auto_1fr_1fr] lg:gap-8">
        <div className="flex items-center gap-5 lg:block">
          <RingView value={p.pct / 100} size={132}>
            <div>
              <div className={`${classic ? "font-display font-extrabold" : "font-light"} text-4xl leading-none tabular-nums`}>
                {p.pct}
                <span className={`text-lg ${t.muted}`}> %</span>
              </div>
              <div className={`mt-1 text-xs ${t.muted}`}>geschafft</div>
            </div>
          </RingView>
          <p className={`max-w-[11rem] text-xs leading-snug lg:mt-3 ${t.muted}`}>Je zur Hälfte sicher gewusste Karten und zuletzt richtig beantwortete Prüfungsfragen.</p>
        </div>

        <div className="space-y-5 lg:contents lg:space-y-0">
          <div className="lg:self-start lg:pt-6">
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <span className={t.sub}>Karteikarten</span>
              <span className={`text-sm tabular-nums ${t.muted}`}>
                {p.cards.solid} von {p.cards.total} sicher
              </span>
            </div>
            <Stack
              total={p.cards.total}
              track={t.track}
              parts={[
                { n: p.cards.solid, label: "sicher", dot: t.solid },
                { n: p.cards.learning, label: "im Lernen", dot: t.learn },
                { n: p.cards.fresh, label: "neu", dot: t.fresh },
              ]}
            />
          </div>
          <div className="lg:self-start lg:pt-6">
            <div className="mb-2.5 flex items-baseline justify-between gap-3">
              <span className={t.sub}>Prüfungsfragen</span>
              <span className={`text-sm tabular-nums ${t.muted}`}>
                {p.quiz.right} von {p.quiz.total} zuletzt richtig
              </span>
            </div>
            <Stack
              total={p.quiz.total}
              track={t.track}
              parts={[
                { n: p.quiz.right, label: "richtig", dot: t.solid },
                { n: p.quiz.wrong, label: "falsch", dot: t.wrong },
                { n: p.quiz.open, label: "offen", dot: t.fresh },
              ]}
            />
          </div>
        </div>
      </div>

      <p className={`mt-5 text-sm ${t.muted}`}>
        {p.answers} {p.answers === 1 ? "Antwort" : "Antworten"} insgesamt · an {p.studyDays} {p.studyDays === 1 ? "Tag" : "Tagen"} gelernt
      </p>

      <ProgressCharts states={states} quiz={quiz} daily={daily} today={today} classic={classic} onCram={onCram} />
    </section>
  );
}
