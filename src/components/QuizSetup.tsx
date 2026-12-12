"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_QUIZ, KINDS, NEU_SUBS, KIND_LABEL, QUESTIONS, TOPICS, matching, type Kind, type QStat, type QuizConfig } from "@/lib/questions";
import { Button, Ruler, Seg } from "./ui";

const KEY = "eship-quiz-config";

/**
 * Umfang als Strichskala: jede Zahl ist ein Schritt, ganz rechts = alle.
 * Bedienbar mit Maus ziehen, Mausrad/Trackpad über der Skala und Pfeiltasten.
 */
function CountRuler({ value, max, onChange }: { value: number; max: number; onChange: (v: number) => void }) {
  const wrap = useRef<HTMLDivElement>(null);
  const live = useRef({ value, max, onChange });
  live.current = { value, max, onChange };
  const acc = useRef(0);
  const last = useRef({ t: 0, streak: 0 });

  // Mausrad: nach oben/rechts = mehr. Muss ein nicht-passiver Listener sein, sonst scrollt die Seite mit.
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // Zoom-Geste nicht abfangen
      const { value: v, max: m, onChange: set } = live.current;
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
      const dy = e.deltaY * unit;
      const dx = e.deltaX * unit;
      const d = Math.abs(dx) > Math.abs(dy) ? dx : -dy; // oben/rechts = positiv
      if ((d > 0 && v >= m) || (d < 0 && v <= 1)) return; // am Anschlag: Seite darf scrollen
      e.preventDefault();
      const t = e.timeStamp;
      last.current.streak = t - last.current.t < 60 ? last.current.streak + 1 : 0;
      last.current.t = t;
      let steps: number;
      if (Math.abs(d) >= 50) {
        // Rasterrad: ein Rastpunkt = ein Schritt, schnelles Drehen beschleunigt
        steps = Math.sign(d) * (1 + Math.min(7, Math.floor(last.current.streak / 3)));
        acc.current = 0;
      } else {
        // Trackpad: kleine Beträge sammeln, bis ein Schritt voll ist
        acc.current += d;
        steps = Math.trunc(acc.current / 12);
        acc.current -= steps * 12;
      }
      if (steps) set(Math.max(1, Math.min(m, v + steps)));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  const pos = max <= 1 ? 1 : (value - 1) / (max - 1);
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <div className="text-3xl font-light leading-none tracking-tight tabular-nums">{value >= max ? "Alle" : value}</div>
        <div className="text-sm tabular-nums text-ink/55">{value >= max ? `${max} Fragen` : `von ${max}`}</div>
      </div>
      <div ref={wrap} className="ruler-wrap relative mt-3 cursor-ew-resize" title="Ziehen, Mausrad oder Pfeiltasten">
        <Ruler count={61} every={6} pos={pos} />
        <input
          type="range"
          min={1}
          max={max}
          step={1}
          value={value}
          aria-label="Anzahl der Fragen"
          aria-valuetext={value >= max ? `Alle ${max} Fragen` : `${value} Fragen`}
          onChange={(e) => onChange(Number(e.target.value))}
          className="ruler-range absolute inset-0 h-full w-full cursor-ew-resize"
        />
      </div>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-ink/50">
        <span>1</span>
        <span className="hidden sm:inline">Mausrad oder Pfeiltasten</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

export function QuizSetup({ stats, onStart }: { stats: Record<string, QStat>; onStart: (c: QuizConfig) => void }) {
  const [cfg, setCfg] = useState<QuizConfig>(DEFAULT_QUIZ);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(KEY) ?? "null");
      if (saved) {
        const { kind, ...rest } = saved; // alter Stand: eine Fragenart oder „both“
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
  const max = Math.max(n, 1);
  const isAll = cfg.count === 0 || cfg.count >= max;
  const value = isAll ? max : Math.max(1, cfg.count);
  const play = Math.min(cfg.count > 0 ? cfg.count : n, n);

  return (
    <section className="glass flex flex-col p-5 sm:p-6 lg:col-span-7">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-xl font-light">Prüfungsfragen</h2>
        <p className="text-sm text-ink/55">
          {total("exam")} aus echten Klausuren, {total("practice")} zum Üben, {total("alt")} Altklausuren, {total("feeb")} FEEB, {total("neu")} neue Altklausurfragen · {answered} beantwortet
        </p>
      </div>

      <div className="mt-5 grid gap-x-8 gap-y-5 md:grid-cols-2">
        <div className="space-y-4">
          <div>
            <div className="mb-1.5 pl-1 text-sm text-ink/60">Modus</div>
            <Seg
              label="Modus"
              value={cfg.mode}
              onChange={(mode) => set({ mode })}
              options={[
                { v: "random", label: "Zufällig", hint: "aus allen Wochen" },
                { v: "topic", label: "Nach Thema", hint: "Wochen wählen" },
              ]}
            />
          </div>
          <div>
            <div className="mb-1.5 pl-1 text-sm text-ink/60">Fragenart</div>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Fragenart">
              {([["practice", "Übung"], ["exam", "Klausur"], ["alt", "Altklausur"], ["feeb", "FEEB"], ["neu", "Neue Altklausurfragen"]] as [Kind, string][]).map(([k, label]) => {
                const on = cfg.kinds.includes(k);
                return (
                  <button
                    key={k}
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => set({ kinds: on ? (cfg.kinds.length > 1 ? cfg.kinds.filter((x) => x !== k) : cfg.kinds) : [...cfg.kinds, k] })}
                    className={`rounded-full px-4 py-2 text-sm leading-tight transition active:scale-[0.97] ${on ? "bg-fg/[0.14] font-medium text-ink shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.25)]" : "bg-fg/[0.05] text-ink/55 hover:text-ink"}`}
                  >
                    {label} <span className="tabular-nums text-ink/45">{total(k)}</span>
                  </button>
                );
              })}
              <button onClick={() => set({ kinds: KINDS })} className="px-2 text-sm text-ink/55 underline-offset-4 hover:text-ink hover:underline">
                Alle
              </button>
            </div>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <div className="mb-1.5 pl-1 text-sm text-ink/60">Umfang</div>
            <div className="rounded-3xl bg-fg/[0.05] px-5 pb-3 pt-4 shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.06)]">
              <CountRuler value={value} max={max} onChange={(v) => set({ count: v >= max ? 0 : v })} />
            </div>
          </div>
          <div>
            <div className="mb-1.5 pl-1 text-sm text-ink/60">Fokus</div>
            <Seg label="Fokus" value={cfg.focus} onChange={(focus) => set({ focus })} options={[{ v: "all", label: "Alle" }, { v: "open", label: "Ungelöste" }]} />
          </div>
        </div>
      </div>

      {cfg.kinds.includes("neu") && (
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between pl-1">
            <span className="text-sm text-ink/60">Neue Altklausurfragen: Klausuren</span>
            <button onClick={() => set({ subs: [] })} className="rounded-full px-2 py-0.5 text-sm text-ink/70 underline underline-offset-4 hover:text-ink">
              {subs.length ? "alle Klausuren" : "alle gewählt"}
            </button>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Klausuren">
            {NEU_SUBS.map((sub) => {
              const on = subs.length === 0 || subs.includes(sub);
              return (
                <button
                  key={sub}
                  role="checkbox"
                  aria-checked={subs.includes(sub)}
                  title={sub}
                  onClick={() => toggleSub(sub)}
                  className={`rounded-full px-3.5 py-1.5 text-sm leading-tight transition active:scale-[0.97] ${subs.includes(sub) ? "bg-ink font-medium text-void" : on ? "bg-fg/[0.1] text-ink" : "bg-fg/[0.05] text-ink/55 hover:text-ink"}`}
                >
                  {subLabel(sub)} <span className={`tabular-nums ${subs.includes(sub) ? "text-void/60" : "text-ink/45"}`}>{perSub(sub)}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {cfg.mode === "topic" && (
        <div className="mt-5">
          <div className="mb-1.5 flex items-center justify-between pl-1">
            <span className="text-sm text-ink/60">Themen</span>
            <button onClick={() => set({ topics: allTopics ? [] : TOPICS.map((t) => t.id) })} className="rounded-full px-2 py-0.5 text-sm text-ink/70 underline underline-offset-4 hover:text-ink">
              {allTopics ? "alle abwählen" : "alle wählen"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {TOPICS.map((t) => {
              const on = cfg.topics.includes(t.id);
              return (
                <button
                  key={t.id}
                  onClick={() => toggle(t.id)}
                  aria-pressed={on}
                  className={`rounded-2xl px-4 py-3 text-left transition active:scale-95 ${on ? "bg-ink text-void" : "bg-fg/[0.06] text-ink shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.06)] hover:bg-fg/[0.11]"}`}
                >
                  <div className="flex items-center justify-between gap-2 font-medium leading-tight">
                    <span>{t.label}</span>
                    <span className={`text-xs font-normal tabular-nums ${on ? "text-void/60" : "text-ink/50"}`}>{perTopic(t.id)}</span>
                  </div>
                  <div className={`truncate text-xs ${on ? "text-void/70" : "text-ink/55"}`}>{t.sub}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="mt-auto pt-6">
        <Button size="lg" className="w-full justify-between" trailing disabled={n === 0 || (cfg.mode === "topic" && cfg.topics.length === 0)} onClick={() => onStart(cfg)}>
          {cfg.mode === "topic" && cfg.topics.length === 0 ? "Thema wählen" : n === 0 ? "Keine Fragen" : `${play} ${play === 1 ? "Frage" : "Fragen"} starten`}
        </Button>
        {cfg.mode === "topic" && cfg.topics.length > 0 && <p className="mt-3 text-center text-xs text-ink/55">{n} passende Fragen im Pool</p>}
      </div>
    </section>
  );
}
