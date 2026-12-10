"use client";
import { useEffect, useMemo, useState } from "react";
import { CARDS, DECKS, DEFAULT_PLAN_CONFIG, deckLabel, effectiveDeckDays, deckRange, NEW_CUTOFF_DAYS, buildPlan, normalizeConfig, shiftDay, type PlanConfig, type PlanMode } from "@/lib/plan";
import { dayKey, parseDay } from "@/lib/srs";
import { Button as ClassicButton } from "./classic/ui";
import { Button } from "./ui";

const SHORT = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "numeric" });
const LONG = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long" });
const WEEK: { n: number; label: string }[] = [
  { n: 1, label: "Mo" },
  { n: 2, label: "Di" },
  { n: 3, label: "Mi" },
  { n: 4, label: "Do" },
  { n: 5, label: "Fr" },
  { n: 6, label: "Sa" },
  { n: 0, label: "So" },
];
const MODES: { v: PlanMode; label: string; hint: string }[] = [
  { v: "auto", label: "Automatisch", hint: "Ab deiner Registrierung, gleichmäßig bis kurz vor die Klausur." },
  { v: "weekly", label: "Wochenweise", hint: "Ein Stapel nach dem anderen, Vorlesungswochen bleiben zusammen." },
  { v: "custom", label: "Eigener Plan", hint: "Start, Lerntage und Karten pro Tag selbst festlegen." },
];

/**
 * Lernplan zusammenstellen. Der Prüfungstag ist der Anker: davon aus wird rückwärts geplant
 * (Klausur-Fokus, Generalprobe, letzte neue Karten). Das ändert nur die Zukunft, nie den Lernstand der Karten.
 */
export function PlanSheet({ config, regDay, classic = false, onSave, onClose }: { config: PlanConfig; regDay?: string; classic?: boolean; onSave: (c: PlanConfig) => void; onClose: () => void }) {
  const [draft, setDraft] = useState<PlanConfig>(config);
  const today = dayKey();
  const set = (patch: Partial<PlanConfig>) => setDraft((d) => normalizeConfig({ ...d, ...patch }));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const deckDays = useMemo(() => (draft.mode === "custom" ? effectiveDeckDays(draft, regDay) : null), [draft, regDay]);
  const dayOptions = useMemo(() => {
    const last = shiftDay(draft.examDay, -NEW_CUTOFF_DAYS);
    let first = draft.startDay ?? (regDay && regDay > today ? regDay : today);
    if (first < today) first = today;
    const all: string[] = [];
    for (let d = first; d <= last && all.length < 120; d = shiftDay(d, 1)) all.push(d);
    return all.length ? all : [last];
  }, [draft.examDay, draft.startDay, regDay, today]);
  /** Stapel auf einen Tag legen. Die Reihenfolge der Stapel bleibt erhalten: frühere rücken mit nach vorn, spätere nach hinten. */
  const moveDeck = (idx: number, day: string) => {
    if (!deckDays) return;
    const arr = DECKS.map((d) => deckDays[d.id]);
    arr[idx] = day;
    for (let j = idx - 1; j >= 0; j--) if (arr[j] > day) arr[j] = day;
    for (let j = idx + 1; j < arr.length; j++) if (arr[j] < day) arr[j] = day;
    set({ deckDays: Object.fromEntries(DECKS.map((d, i) => [d.id, arr[i]])) });
  };

  const plan = useMemo(() => buildPlan(draft, regDay), [draft, regDay]);
  const newDays = plan.filter((p) => p.newCards > 0);
  const maxPerDay = Math.max(...newDays.map((p) => p.newCards));
  const lastNew = newDays[newDays.length - 1].day;
  const daysToExam = Math.round((parseDay(draft.examDay) - parseDay(today)) / 86_400_000);
  const upcoming = newDays.filter((p) => p.day >= today);

  const warn: string[] = [];
  if (daysToExam < 0) warn.push("Dieser Prüfungstag liegt in der Vergangenheit.");
  else if (daysToExam < NEW_CUTOFF_DAYS + 1) warn.push("Bis zur Klausur bleibt kaum Zeit. Neue Karten werden auf die Resttage verteilt.");
  else if (!upcoming.length) warn.push(`Die geplanten Tage mit neuen Karten sind vorbei. Offene Karten werden gleichmäßig auf die Tage bis zur Klausur verteilt.`);
  if (maxPerDay > 60) warn.push(`Bis zu ${maxPerDay} neue Karten an einem Tag: das ist viel. Mehr Lerntage oder ein früherer Start entlasten.`);
  if (draft.mode === "custom" && draft.cardsPerDay && Math.ceil(CARDS.length / draft.cardsPerDay) > plan.filter((p) => p.newCards > 0).length)
    warn.push("Mit so wenigen Karten pro Tag werden nicht alle Karten rechtzeitig neu. Es sind nicht genug Lerntage da.");

  const t = classic
    ? {
        panel: "cl-glass bg-night-2 p-5 text-white shadow-2xl",
        h: "font-display text-2xl font-extrabold",
        sub: "text-sm font-bold text-white/60",
        label: "text-sm font-extrabold text-white/80",
        input: "cl-input !py-2 !text-base",
        on: "bg-brezn text-night",
        off: "bg-white/10 text-white hover:bg-white/20",
        chip: "rounded-xl bg-white/10 px-2.5 py-1.5 text-xs font-bold",
        warn: "rounded-2xl bg-brezn/20 px-4 py-3 text-sm font-bold text-brezn",
        box: "rounded-2xl bg-white/5 p-3",
      }
    : {
        panel: "glass bg-void p-5 sm:p-6",
        h: "text-xl font-light tracking-tight",
        sub: "text-sm text-ink/60",
        label: "text-sm text-ink/70",
        input: "input !py-2.5 !text-base",
        on: "bg-ink text-void",
        off: "bg-fg/[0.07] text-ink/80 hover:bg-fg/[0.12]",
        chip: "rounded-xl bg-fg/[0.07] px-2.5 py-1.5 text-xs",
        warn: "rounded-2xl bg-marker/20 px-4 py-3 text-sm text-marker-ink",
        box: "rounded-2xl bg-fg/[0.05] p-3",
      };
  const Btn = classic ? ClassicButton : Button;
  const pill = (on: boolean) => `rounded-full px-4 py-2 text-sm font-medium transition active:scale-95 ${on ? t.on : t.off}`;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-6" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Lernplan anpassen" onClick={(e) => e.stopPropagation()} className={`${t.panel} max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-b-none sm:rounded-b-[1.75rem]`}>
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className={t.h}>Lernplan anpassen</h2>
            <p className={`mt-1 ${t.sub}`}>Alles richtet sich nach dem Prüfungstag. Dein Lernfortschritt bleibt dabei unverändert.</p>
          </div>
          <button onClick={onClose} aria-label="Schließen" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${t.off}`}>
            ✕
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <label className="block">
            <span className={t.label}>Prüfungstag</span>
            <input type="date" value={draft.examDay} min={today} onChange={(e) => e.target.value && set({ examDay: e.target.value })} className={`${t.input} mt-1.5`} />
            <span className={`mt-1 block text-xs ${t.sub}`}>
              {LONG.format(new Date(parseDay(draft.examDay)))} · Neue Karten kommen bis {SHORT.format(new Date(parseDay(shiftDay(draft.examDay, -NEW_CUTOFF_DAYS))))}, danach wird nur noch gefestigt.
            </span>
          </label>

          <div>
            <span className={t.label}>Plan</span>
            <div className="mt-1.5 flex flex-wrap gap-2" role="radiogroup" aria-label="Plan">
              {MODES.map((m) => (
                <button key={m.v} role="radio" aria-checked={draft.mode === m.v} onClick={() => set({ mode: m.v })} className={pill(draft.mode === m.v)}>
                  {m.label}
                </button>
              ))}
            </div>
            <p className={`mt-2 text-xs ${t.sub}`}>{MODES.find((m) => m.v === draft.mode)?.hint}</p>
          </div>

          {draft.mode === "custom" && (
            <div className={`space-y-4 ${t.box}`}>
              <label className="block">
                <span className={t.label}>Start</span>
                <input type="date" value={draft.startDay ?? newDays[0]?.day ?? today} max={shiftDay(draft.examDay, -NEW_CUTOFF_DAYS)} onChange={(e) => e.target.value && set({ startDay: e.target.value })} className={`${t.input} mt-1.5`} />
              </label>
              <div>
                <span className={t.label}>Lerntage mit neuen Karten</span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {WEEK.map((w) => {
                    const on = draft.studyDays.includes(w.n);
                    return (
                      <button
                        key={w.n}
                        aria-pressed={on}
                        onClick={() => set({ studyDays: on ? draft.studyDays.filter((x) => x !== w.n) : [...draft.studyDays, w.n] })}
                        className={`h-10 w-11 rounded-full text-sm font-medium transition active:scale-95 ${on ? t.on : t.off}`}
                      >
                        {w.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <label className="block">
                <span className={t.label}>Höchstens neue Karten pro Tag (leer = gleichmäßig)</span>
                <input
                  type="number"
                  min={1}
                  max={500}
                  inputMode="numeric"
                  value={draft.cardsPerDay ?? ""}
                  placeholder="automatisch"
                  onChange={(e) => set({ cardsPerDay: e.target.value ? Number(e.target.value) : null })}
                  className={`${t.input} mt-1.5`}
                />
              </label>
              {deckDays && (
                <div>
                  <div className="flex items-baseline justify-between gap-3">
                    <span className={t.label}>Sets auf Tage verteilen</span>
                    {draft.deckDays && (
                      <button onClick={() => set({ deckDays: null })} className={`text-xs underline ${t.sub}`}>
                        zurücksetzen
                      </button>
                    )}
                  </div>
                  <p className={`mt-1 text-xs ${t.sub}`}>Wähle für jedes Set den Tag, an dem es neu dazukommt. Die Reihenfolge der Sets bleibt erhalten, benachbarte Sets rücken mit.</p>
                  <div className="mt-2 space-y-1.5">
                    {DECKS.map((d, i) => {
                      const r = deckRange(d.id);
                      return (
                        <div key={d.id} className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate text-sm" title={deckLabel(d)}>
                            {deckLabel(d)} <span className={`text-xs tabular-nums ${t.sub}`}>· {r ? r.to - r.from : 0}</span>
                          </span>
                          <select
                            aria-label={`Tag für ${deckLabel(d)}`}
                            value={deckDays[d.id]}
                            onChange={(e) => moveDeck(i, e.target.value)}
                            className={`${t.input} !w-auto shrink-0 !py-1.5 !text-sm`}
                          >
                            {!dayOptions.includes(deckDays[d.id]) && <option value={deckDays[d.id]}>{SHORT.format(new Date(parseDay(deckDays[d.id])))}</option>}
                            {dayOptions.map((o) => (
                              <option key={o} value={o}>
                                {SHORT.format(new Date(parseDay(o)))}
                              </option>
                            ))}
                          </select>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <span className={t.label}>So sieht dein Plan aus</span>
              <span className={`text-xs tabular-nums ${t.sub}`}>
                {newDays.length} {newDays.length === 1 ? "Lerntag" : "Lerntage"} · {CARDS.length} Karten · bis zu {maxPerDay} pro Tag
              </span>
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {newDays.map((p) => (
                <span key={p.day} className={`${t.chip} tabular-nums`} title={p.title}>
                  {SHORT.format(new Date(parseDay(p.day)))} · {p.newCards}
                </span>
              ))}
            </div>
            <p className={`mt-2 text-xs ${t.sub}`}>
              Letzte neue Karten: {SHORT.format(new Date(parseDay(lastNew)))} · Klausur-Fokus {SHORT.format(new Date(parseDay(shiftDay(draft.examDay, -2))))} · Generalprobe {SHORT.format(new Date(parseDay(shiftDay(draft.examDay, -1))))}
            </p>
          </div>

          {warn.map((w) => (
            <p key={w} className={t.warn}>
              {w}
            </p>
          ))}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <button onClick={() => setDraft({ ...DEFAULT_PLAN_CONFIG })} className={`text-sm underline ${t.sub}`}>
            Auf Standard zurücksetzen
          </button>
          <div className="flex gap-2">
            <Btn variant="ghost" size="sm" onClick={onClose}>
              Abbrechen
            </Btn>
            <Btn
              variant={classic ? "blue" : "primary"}
              size="sm"
              onClick={() => {
                onSave(draft);
                onClose();
              }}
            >
              Plan speichern
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}
