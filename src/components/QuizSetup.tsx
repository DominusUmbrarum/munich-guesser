"use client";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_QUIZ, QUESTIONS, TOPICS, matching, type KindChoice, type QStat, type QuizConfig } from "@/lib/questions";
import { Button } from "./ui";

const KEY = "eship-quiz-config";

function Seg<T extends string | number>({ value, onChange, options, cols }: { value: T; onChange: (v: T) => void; options: { v: T; label: string; hint?: string }[]; cols?: number }) {
  return (
    <div className={cols ? "grid gap-1 rounded-3xl bg-white/10 p-1" : "flex rounded-full bg-white/10 p-1"} style={cols ? { gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` } : undefined}>
      {options.map((o) => (
        <button
          key={String(o.v)}
          onClick={() => onChange(o.v)}
          className={`flex-1 rounded-full px-2 py-2 font-display text-sm font-extrabold leading-tight transition active:scale-95 sm:text-base ${
            value === o.v ? "bg-brezn text-night shadow" : "text-white/70 hover:text-white"
          }`}
        >
          {o.label}
          {o.hint && <span className="block text-[10px] font-bold opacity-70">{o.hint}</span>}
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
    <section className="glass p-5">
      <h2 className="font-display text-2xl font-extrabold">📝 Prüfungsfragen</h2>
      <p className="text-sm font-bold text-white/60">
        {total("exam")} echte Klausur · {total("alt")} Altklausuren · {total("feeb")} FEEB · {total("practice")} Übung · {answered} beantwortet
      </p>

      <div className="mt-4 space-y-3">
        <div>
          <div className="mb-1 text-xs font-extrabold uppercase tracking-wider text-isar-light">Modus</div>
          <Seg
            value={cfg.mode}
            onChange={(mode) => set({ mode })}
            options={[
              { v: "random", label: "🎲 Zufällig", hint: "aus allen Wochen" },
              { v: "topic", label: "📚 Nach Thema", hint: "Wochen wählen" },
            ]}
          />
        </div>

        <div>
          <div className="mb-1 text-xs font-extrabold uppercase tracking-wider text-isar-light">Fragenart</div>
          <Seg
            value={cfg.kind}
            onChange={(kind) => set({ kind })}
            options={[
              { v: "practice", label: "Übung", hint: `${total("practice")}` },
              { v: "exam", label: "Echte Klausur", hint: `${total("exam")}` },
              { v: "alt", label: "Altklausuren", hint: `${total("alt")}` },
              { v: "feeb", label: "FEEB", hint: `${total("feeb")}` },
              { v: "both", label: "Alle", hint: `${total("both")}` },
            ]}
            cols={3}
          />
        </div>

        {cfg.mode === "topic" && (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-isar-light">Themen</span>
              <button onClick={() => set({ topics: allTopics ? [] : TOPICS.map((t) => t.id) })} className="text-xs font-bold text-isar-light underline">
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
                    className={`rounded-2xl border-2 px-3 py-2 text-left transition active:scale-95 ${on ? "border-brezn bg-brezn/20" : "border-white/10 bg-white/5 hover:bg-white/10"}`}
                  >
                    <div className="flex items-center justify-between font-display font-extrabold leading-tight">
                      <span>{t.label}</span>
                      <span className="text-xs text-white/50">{perTopic(t.id)}</span>
                    </div>
                    <div className="truncate text-xs font-bold text-white/60">{t.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="mb-1 text-xs font-extrabold uppercase tracking-wider text-isar-light">Umfang</div>
            <Seg value={cfg.count} onChange={(count) => set({ count })} options={[{ v: 10, label: "10" }, { v: 20, label: "20" }, { v: 40, label: "40" }, { v: 0, label: "Alle" }]} />
          </div>
          <div>
            <div className="mb-1 text-xs font-extrabold uppercase tracking-wider text-isar-light">Fokus</div>
            <Seg value={cfg.focus} onChange={(focus) => set({ focus })} options={[{ v: "all", label: "Alle" }, { v: "open", label: "Ungelöste" }]} />
          </div>
        </div>
      </div>

      <Button size="lg" className="mt-4 w-full" disabled={n === 0 || (cfg.mode === "topic" && cfg.topics.length === 0)} onClick={() => onStart(cfg)}>
        {cfg.mode === "topic" && cfg.topics.length === 0 ? "Thema wählen" : n === 0 ? "Keine Fragen" : `${play} Fragen starten`} 🚀
      </Button>
      {cfg.mode === "topic" && cfg.topics.length > 0 && <p className="mt-2 text-center text-xs font-bold text-white/50">{n} passende Fragen im Pool</p>}
    </section>
  );
}
