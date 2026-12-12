"use client";
import { useEffect, useMemo, useState } from "react";
import { DEFAULT_QUIZ, KINDS, NEU_SUBS, QUESTIONS, TOPICS, matching, type Kind, type QStat, type QuizConfig } from "@/lib/questions";
import { Button } from "./ui";

const KEY = "eship-quiz-config";

function Seg<T extends string | number>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { v: T; label: string; hint?: string }[] }) {
  return (
    <div className="flex rounded-full bg-white/10 p-1">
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
      if (saved) {
        const { kind, ...rest } = saved;
        const kinds: Kind[] = (Array.isArray(rest.kinds) ? rest.kinds : kind && kind !== "both" ? [kind] : []).filter((k: Kind) => KINDS.includes(k));
        // gespeichert vor den „Neuen Altklausurfragen“ (kein subs-Feld): die neue Fragenart einmal dazunehmen
        if (!Array.isArray(rest.subs) && kinds.length && !kinds.includes("neu")) kinds.push("neu");
        const subs = (Array.isArray(rest.subs) ? rest.subs : []).filter((x: string) => NEU_SUBS.includes(x));
        setCfg({ ...DEFAULT_QUIZ, ...rest, subs, kinds: kinds.length ? kinds : DEFAULT_QUIZ.kinds });
      }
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
  const total = (k: Kind) => QUESTIONS.filter((q) => q.kind === k).length;
  const perTopic = (id: string) => QUESTIONS.filter((q) => q.topic === id && cfg.kinds.includes(q.kind)).length;
  const answered = Object.keys(stats).length;
  const allTopics = cfg.topics.length === TOPICS.length;

  const subs = cfg.subs ?? [];
  const perSub = (sub: string) => QUESTIONS.filter((q) => q.kind === "neu" && q.sub === sub && (cfg.mode !== "topic" || cfg.topics.includes(q.topic))).length;
  const toggleSub = (sub: string) => set({ subs: subs.includes(sub) ? subs.filter((x) => x !== sub) : [...subs, sub] });
  const subLabel = (sub: string) => sub.replace(/ · Prof\. \S+$/, "").replace(" · ohne Schlüssel (Teil B)", " ohne Schlüssel");
  const toggle = (id: string) => set({ topics: cfg.topics.includes(id) ? cfg.topics.filter((t) => t !== id) : [...cfg.topics, id] });
  const play = Math.min(cfg.count > 0 ? cfg.count : n, n);

  return (
    <section className="cl-glass p-5">
      <h2 className="font-display text-2xl font-extrabold">📝 Prüfungsfragen</h2>
      <p className="text-sm font-bold text-white/60">
        {total("exam")} echte Klausurfragen + {total("practice")} Übungsfragen + {total("feeb")} FEEB · {answered} schon beantwortet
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
          <div className="flex flex-wrap gap-2">
            {([["practice", "Übung"], ["exam", "Echte Klausur"], ["alt", "Altklausur"], ["feeb", "FEEB"], ["neu", "Neue Altklausurfragen"]] as [Kind, string][]).map(([k, label]) => {
              const on = cfg.kinds.includes(k);
              return (
                <button
                  key={k}
                  onClick={() => set({ kinds: on ? (cfg.kinds.length > 1 ? cfg.kinds.filter((x) => x !== k) : cfg.kinds) : [...cfg.kinds, k] })}
                  className={`rounded-full px-3 py-2 font-display text-sm font-extrabold transition active:scale-95 ${on ? "bg-brezn text-night" : "bg-white/10 text-white/70"}`}
                >
                  {label} <span className="text-[10px] opacity-70">{total(k)}</span>
                </button>
              );
            })}
          </div>
        </div>

        {cfg.kinds.includes("neu") && (
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-isar-light">Neue Altklausurfragen: Klausuren</span>
              <button onClick={() => set({ subs: [] })} className="text-xs font-bold text-isar-light underline">
                {subs.length ? "alle Klausuren" : "alle gewählt"}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {NEU_SUBS.map((sub) => (
                <button
                  key={sub}
                  title={sub}
                  onClick={() => toggleSub(sub)}
                  className={`rounded-full px-3 py-1.5 font-display text-xs font-extrabold transition active:scale-95 ${subs.includes(sub) ? "bg-brezn text-night" : subs.length === 0 ? "bg-white/15 text-white" : "bg-white/10 text-white/60"}`}
                >
                  {subLabel(sub)} <span className="text-[10px] opacity-70">{perSub(sub)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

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
            {(() => {
              const max = Math.max(n, 5);
              const isAll = cfg.count === 0 || cfg.count >= max;
              const value = isAll ? max : Math.max(5, cfg.count);
              return (
                <div className="rounded-2xl bg-white/10 px-4 py-2.5">
                  <div className="mb-1 text-center font-display text-lg font-extrabold">{isAll ? `Alle (${n})` : cfg.count}</div>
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
                    className="w-full accent-brezn"
                  />
                </div>
              );
            })()}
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
