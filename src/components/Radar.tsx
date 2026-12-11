"use client";
import { useMemo } from "react";
import { DEFAULT_QUIZ, type QStat, type QuizConfig } from "@/lib/questions";
import { topicRadar, weakestFirst } from "@/lib/radar";
import { Button as AuraButton } from "./ui";
import { Button as ClassicButton } from "./classic/ui";

/** Wo bin ich in den Prüfungsfragen am schwächsten? Ein Klick startet das Üben. */
export function Radar({ quiz, classic, onQuiz, className = "" }: { quiz: Record<string, QStat>; classic: boolean; onQuiz: (c: QuizConfig) => void; className?: string }) {
  const Button = classic ? ClassicButton : AuraButton;
  const rows = useMemo(() => weakestFirst(topicRadar(quiz)), [quiz]);
  const openTotal = rows.reduce((a, r) => a + r.open, 0);
  const muted = classic ? "text-white/60" : "text-ink/55";
  const practice = (id: string) => onQuiz({ mode: "topic", kinds: DEFAULT_QUIZ.kinds, topics: [id], focus: "all", count: 20 });

  return (
    <section className={`${classic ? "cl-glass p-5" : "glass p-5 sm:p-6"} flex flex-col gap-4 ${className}`} aria-label="Schwächen-Radar">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className={classic ? "font-display text-2xl font-extrabold" : "text-xl font-light"}>{classic ? "🎯 Schwächen-Radar" : "Schwächen-Radar"}</h2>
        <p className={`text-sm tabular-nums ${classic ? "font-bold" : ""} ${muted}`}>{openTotal} offene Fragen</p>
      </div>

      <ul className="flex flex-1 flex-col justify-between gap-2.5">
        {rows.map((r) => {
          const pct = r.rate === null ? 0 : Math.round(r.rate * 100);
          const weak = r.rate !== null && r.rate < 0.7;
          return (
            <li key={r.id} className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3 text-sm">
                  <span className={`truncate ${classic ? "font-bold" : ""}`}>
                    {r.label} <span className={muted}>· {r.sub}</span>
                  </span>
                  <span className={`shrink-0 tabular-nums ${weak ? (classic ? "text-hit" : "text-rose") : muted}`}>{r.rate === null ? "noch zu wenig" : `${pct}%`}</span>
                </div>
                <div className={`mt-1.5 h-1.5 overflow-hidden rounded-full ${classic ? "bg-white/10" : "bg-fg/10"}`}>
                  <div className={`h-full rounded-full transition-[width] duration-500 ${weak ? (classic ? "bg-hit" : "bg-rose") : classic ? "bg-wiesn" : "bg-sage"}`} style={{ width: `${r.rate === null ? 0 : Math.max(pct, 3)}%` }} />
                </div>
                <div className={`mt-1 text-xs tabular-nums ${muted}`}>
                  {r.answered}/{r.total} beantwortet · {r.open} offen
                </div>
              </div>
              <Button variant="ghost" size="sm" disabled={r.total === 0} onClick={() => practice(r.id)}>
                Üben
              </Button>
            </li>
          );
        })}
      </ul>

      <Button
        size="lg"
        className="w-full justify-between"
        {...(classic ? {} : { trailing: true })}
        disabled={openTotal === 0}
        onClick={() => onQuiz({ mode: "random", kinds: DEFAULT_QUIZ.kinds, topics: [], focus: "open", count: 20 })}
      >
        Alle offenen Fragen üben
      </Button>
    </section>
  );
}
