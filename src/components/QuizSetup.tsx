"use client";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_QUIZ, QUESTIONS, TOPICS, matching, type KindChoice, type QStat, type QuizConfig } from "@/lib/questions";
import { Button, Ruler } from "./ui";

const KEY = "eship-quiz-config";

function Seg<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: string; hint?: string }[] }) {
  return (
    <div className="flex rounded-full bg-white/[0.07] p-1" role="radiogroup">
      {options.map((o) => (
        <button
          key={String(o.v)}
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={`flex-1 rounded-full px-2 py-2.5 text-sm font-medium leading-tight transition active:scale-95 sm:text-[15px] ${
            value === o.v ? "bg-ink text-void shadow-[0_0_22px_rgba(243,240,234,0.25)]" : "text-ink/65 hover:text-ink"
          }`}
        >
          {o.label}
          {o.hint && <span className={`block text-[11px] font-normal ${value === o.v ? "text-void/60" : "text-ink/40"}`}>{o.hint}</span>}
        </button>
      ))}
    </div>
  );
}

export function QuizSetup({ stats, onStart }: { stats: Record<string, QStat>; onStart: (c: QuizConfig) => void }) {
  const [cfg, setCfg] = useState<QuizConfig>(DEFAULT_QUIZ);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (saved) setCfg({ ...DEFAULT_QUIZ, ...saved });
    } catch {}
  }, []);
  const set = (patch: Partial<QuizConfig>) =>
    setCfg((c) => {
      const n = { ...c, ...patch };
      try {
        localStorage.setItem(KEY, JSON.stringify(n));
      } catch {}
      return n;
    });

  const n = useMemo(() => matching(cfg, stats).length, [cfg, stats]);
  const total = (k: KindChoice) => QUESTIONS.filter((q) => k === "both" || q.kind === k).length;
  const perTopic = (id: string) => QUESTIONS.filter((q) => q.topic === id && (cfg.kind === "both" || q.kind === cfg.kind)).length;
  const answered = Object.keys(stats).length;
  const allTopics = cfg.topics.length === TOPICS.length;

  const toggle = (id: string) => set({ topics: cfg.topics.includes(id) ? cfg.topics.filter((t) => t !== id) : [...cfg.topics, id] });
  const play = Math.min(cfg.count > 0 ? cfg.count : n, n);

  return (
    <section className="tile aura-cobalt p-5 sm:p-6">
      <h2 className="text-xl font-light">Prüfungsfragen</h2>
      <p className="text-sm text-ink/70">
        {total("exam")} echte Klausurfragen und {total("practice")} Übungsfragen. {answered} schon beantwortet.
      </p>

      <div className="mt-5 space-y-4">
        <div>
          <div className="mb-1.5 pl-1 text-sm text-ink/70">Modus</div>
          <Seg
            value={cfg.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { v: "random", label: "Zufällig", hint: "aus allen Wochen" },
              { v: "topic", label: "Nach Thema", hint: "Wochen wählen" },
            ]}
          />
        </div>

        <div>
          <div className="mb-1.5 pl-1 text-sm text-ink/70">Fragenart</div>
          <Seg
            value={cfg.kind}
            onChange={(kind) => set({ kind })}
            options={[
              { v: "practice", label: "Übung", hint: `${total("practice")}` },
              { v: "exam", label: "Echte Klausur", hint: `${total("exam")}` },
              { v: "both", label: "Beides", hint: `${total("both")}` },
            ]}
          />
        </div>

        {cfg.mode === "topic" && (
          <div>
            <div className="mb-1.5 flex items-center justify-between pl-1">
              <span className="text-sm text-ink/70">Themen</span>
              <button onClick={() => set({ topics: allTopics ? [] : TOPICS.map((t) => t.id) })} className="rounded-full px-2 py-0.5 text-sm text-ink/70 underline underline-offset-4 hover:text-ink">
                {allTopics ? "alle abwählen" : "alle wählen"}
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {TOPICS.map((t) => {
                const on = cfg.topics.includes(t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() => toggle(t.id)}
                    aria-pressed={on}
                    className={`rounded-3xl px-4 py-3 text-left transition active:scale-95 ${on ? "bg-ink text-void" : "bg-black/30 text-ink hover:bg-black/45"}`}
                  >
                    <div className="flex items-center justify-between font-medium leading-tight">
                      <span>{t.label}</span>
                      <span className={`text-xs font-normal tabular-nums ${on ? "text-void/55" : "text-ink/45"}`}>{perTopic(t.id)}</span>
                    </div>
                    <div className={`truncate text-xs ${on ? "text-void/65" : "text-ink/55"}`}>{t.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1.5 pl-1 text-sm text-ink/70">Umfang</div>
            {(() => {
              const max = Math.max(n, 5);
              const isAll = cfg.count === 0 || cfg.count >= max;
              const value = isAll ? max : Math.max(5, cfg.count);
              return (
                <div className="rounded-3xl bg-black/30 px-5 pb-3 pt-4">
                  <div className="mb-2 text-center text-lg font-light tabular-nums">{isAll ? `Alle (${n})` : cfg.count}</div>
                  <div className="relative">
                    <Ruler count={41} every={5} marker={Math.round(((value - 5) / Math.max(1, max - 5)) * 40)} lit={Math.round(((value - 5) / Math.max(1, max - 5)) * 40)} />
                    <input
                      type="range"
                      min={5}
                      max={max}
                      step={1}
                      value={value}
                      aria-label="Anzahl der Fragen"
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        // ganz rechts = Alle, sonst auf 5er-Schritte runden
                        set({ count: v >= max - 2 ? 0 : Math.max(5, Math.round(v / 5) * 5) });
                      }}
                      className="ruler-range absolute inset-0 h-full w-full cursor-pointer"
                    />
                  </div>
                  <div className="mt-1 flex justify-between text-xs text-ink/55">
                    <span>5</span>
                    <span>{max}</span>
                  </div>
                </div>
              );
            })()}
          </div>
          <div>
            <div className="mb-1.5 pl-1 text-sm text-ink/70">Fokus</div>
            <Seg value={cfg.focus} onChange={(focus) => set({ focus })} options={[{ v: "all", label: "Alle" }, { v: "open", label: "Ungelöste" }]} />
          </div>
        </div>
      </div>

      <Button size="lg" className="mt-6 w-full justify-between" trailing disabled={n === 0 || (cfg.mode === "topic" && cfg.topics.length === 0)} onClick={() => onStart(cfg)}>
        {cfg.mode === "topic" && cfg.topics.length === 0 ? "Thema wählen" : n === 0 ? "Keine Fragen" : `${play} Fragen starten`}
      </Button>
      {cfg.mode === "topic" && cfg.topics.length > 0 && <p className="mt-3 text-center text-xs text-ink/65">{n} passende Fragen im Pool</p>}
    </section>
  );
}
