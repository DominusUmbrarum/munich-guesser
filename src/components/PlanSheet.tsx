"use client";
import { useEffect, useMemo, useRef, useState } from "react";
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

  const deckDays = useMemo(() => effectiveDeckDays(draft, regDay), [draft, regDay]);
  /** Stapel auf einen Tag legen (oder mit `null` zurück in den Vorrat). Die Reihenfolge der Stapel bleibt erhalten: gesetzte Nachbarn rücken mit. */
  const moveDeck = (idx: number, day: string | null) => {
    const arr = DECKS.map((d) => deckDays[d.id]);
    arr[idx] = day ?? undefined;
    if (day) {
      for (let j = idx - 1; j >= 0; j--) if (arr[j] && arr[j]! > day) arr[j] = day;
      for (let j = idx + 1; j < arr.length; j++) if (arr[j] && arr[j]! < day) arr[j] = day;
    }
    set({ mode: "custom", deckDays: Object.fromEntries(DECKS.flatMap((d, i) => (arr[i] ? [[d.id, arr[i]!]] : []))) });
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
      <div role="dialog" aria-modal="true" aria-label="Lernplan anpassen" onClick={(e) => e.stopPropagation()} className={`${t.panel} max-h-[92dvh] w-full max-w-3xl overflow-y-auto rounded-b-none sm:rounded-b-[1.75rem]`}>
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
                <button key={m.v} role="radio" aria-checked={draft.mode === m.v} onClick={() => set(m.v === "custom" ? { mode: "custom", deckDays: draft.deckDays ?? {} } : { mode: m.v })} className={pill(draft.mode === m.v)}>
                  {m.label}
                </button>
              ))}
            </div>
            <p className={`mt-2 text-xs ${t.sub}`}>{MODES.find((m) => m.v === draft.mode)?.hint}</p>
          </div>

          {draft.mode === "custom" && !draft.deckDays && (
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

          <div>
            <div className="flex items-baseline justify-between gap-3">
              <span className={t.label}>Kalender: Sets auf Tage ziehen</span>
              {draft.deckDays && (
                <button onClick={() => set({ deckDays: null })} className={`text-xs underline ${t.sub}`}>
                  auf Plan zurücksetzen
                </button>
              )}
            </div>
            <p className={`mt-1 text-xs ${t.sub}`}>Zieh ein Set auf einen Tag (oder tippe das Set und dann den Tag). Die Reihenfolge der Sets bleibt erhalten, bereits gesetzte Nachbarn rücken mit.</p>
            <PlanCalendar deckDays={deckDays} pool={draft.mode === "custom" && !!draft.deckDays} today={today} examDay={draft.examDay} onMove={moveDeck} t={t} />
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

const WD = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
type Skin = { on: string; off: string; sub: string; box: string };

/** Farbverlauf je Vorlesungswoche (dieselbe Palette wie die Tagesfarben), Gast-Vorträge umgekehrt. */
const WEEK_GRAD: [string, string][] = [
  ["#F0357F", "#FF6B2C"],
  ["#FF6B2C", "#F2B01E"],
  ["#F2B01E", "#4FC98F"],
  ["#4FC98F", "#2FC4E0"],
  ["#2FC4E0", "#4C6BFF"],
  ["#4C6BFF", "#A56BFF"],
  ["#A56BFF", "#F0357F"],
];
const gradOf = (id: string) => {
  const d = DECKS.find((x) => x.id === id)!;
  const [a, b] = WEEK_GRAD[(d.week - 1) % WEEK_GRAD.length];
  return d.guest ? `linear-gradient(135deg, ${b}, ${a})` : `linear-gradient(135deg, ${a}, ${b})`;
};

/**
 * Kalender von der ersten Lernphase bis zur Klausur. Sets sind farbige Chips, die man per Drag & Drop (oder Tippen) auf Tage legt.
 * Im Eigenen Plan liegen noch nicht gesetzte Sets im Vorrat unter dem Kalender; zurück in den Vorrat ziehen nimmt sie wieder heraus.
 */
function PlanCalendar({ deckDays, pool, today, examDay, onMove, t }: { deckDays: Record<string, string | undefined>; pool: boolean; today: string; examDay: string; onMove: (idx: number, day: string | null) => void; t: Skin }) {
  const [sel, setSel] = useState<string | null>(null);
  const [drag, setDrag] = useState<{ id: string; x: number; y: number } | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);

  const first = useMemo(() => {
    const min = Object.values(deckDays).reduce<string>((a, b) => (b && b < a ? b : a), today);
    return min < today ? min : today;
  }, [deckDays, today]);
  const weeks = useMemo(() => {
    const lead = (new Date(parseDay(first)).getDay() + 6) % 7; // Montag zuerst
    const cells: (string | null)[] = Array(lead).fill(null);
    for (let d = first; d <= examDay; d = shiftDay(d, 1)) cells.push(d);
    while (cells.length % 7) cells.push(null);
    return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  }, [first, examDay]);

  const targetAt = (x: number, y: number) => {
    const el = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>("[data-day],[data-pool]");
    return el ? (el.dataset.pool !== undefined ? "pool" : (el.dataset.day ?? null)) : null;
  };
  const drop = (id: string, target: string | null) => {
    const idx = DECKS.findIndex((d) => d.id === id);
    if (idx < 0 || !target) return;
    if (target === "pool") onMove(idx, null);
    else if (target >= today && target < examDay) onMove(idx, target);
  };

  const onDown = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY, moved: false };
    setDrag({ id, x: e.clientX, y: e.clientY });
    const move = (ev: PointerEvent) => {
      const st = start.current;
      if (!st) return;
      if (Math.hypot(ev.clientX - st.x, ev.clientY - st.y) > 6) st.moved = true;
      setDrag({ id, x: ev.clientX, y: ev.clientY });
      setOver(targetAt(ev.clientX, ev.clientY));
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      const moved = start.current?.moved;
      start.current = null;
      setDrag(null);
      setOver(null);
      if (moved) {
        drop(id, targetAt(ev.clientX, ev.clientY));
        setSel(null);
      } else setSel((c) => (c === id ? null : id));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
  };

  const byDay = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const d of DECKS) {
      const day = deckDays[d.id];
      if (day) m.set(day, [...(m.get(day) ?? []), d.id]);
    }
    return m;
  }, [deckDays]);
  const unplaced = DECKS.filter((d) => !deckDays[d.id]);
  const chipLabel = (id: string) => {
    const d = DECKS.find((x) => x.id === id)!;
    const r = deckRange(id);
    return `W${d.week}${d.guest ? " Gast" : ""} · ${r ? r.to - r.from : 0}`;
  };
  const dragging = drag && start.current?.moved ? drag : null;
  const chip = (id: string, locked: boolean, big = false) => (
    <div
      key={id}
      onPointerDown={locked ? undefined : (e) => onDown(e, id)}
      onClick={(e) => e.stopPropagation()}
      title={deckLabel(DECKS.find((d) => d.id === id)!)}
      style={{ touchAction: "none", backgroundImage: gradOf(id), textShadow: "0 1px 2px rgba(0,0,0,.4)" }}
      className={`truncate rounded-lg font-semibold text-white shadow-sm ${big ? "px-3 py-1.5 text-sm" : "px-1.5 py-1 text-xs"} ${locked ? "" : "cursor-grab active:cursor-grabbing"} ${sel === id ? "ring-2 ring-white" : ""} ${dragging?.id === id ? "opacity-30" : ""}`}
    >
      {chipLabel(id)}
    </div>
  );

  return (
    <div className="mt-2 select-none">
      <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
        {WD.map((w) => (
          <div key={w} className={t.sub}>
            {w}
          </div>
        ))}
      </div>
      <div className="mt-1.5 space-y-1.5">
        {weeks.map((w, i) => (
          <div key={i} className="grid grid-cols-7 gap-1.5">
            {w.map((day, k) => {
              if (!day) return <div key={k} />;
              const past = day < today;
              const isExam = day === examDay;
              const label = day === shiftDay(examDay, -2) ? "Fokus" : day === shiftDay(examDay, -1) ? "Probe" : isExam ? "Klausur" : "";
              const droppable = !past && !isExam;
              const hot = over === day && droppable;
              return (
                <div
                  key={k}
                  data-day={day}
                  onClick={() => sel && droppable && (drop(sel, day), setSel(null))}
                  className={`min-h-[7.5rem] rounded-2xl p-1.5 text-left transition ${t.box} ${isExam ? "ring-1 ring-current" : ""} ${hot ? "ring-2 ring-white" : ""} ${past ? "opacity-45" : ""} ${sel && droppable ? "cursor-pointer outline-dashed outline-1 outline-current/40" : ""}`}
                >
                  <div className="flex items-baseline justify-between gap-1 tabular-nums">
                    <span className="text-sm font-semibold">{Number(day.slice(8))}.</span>
                    <span className={`truncate text-[10px] ${t.sub}`}>{label || `${Number(day.slice(5, 7))}.`}</span>
                  </div>
                  <div className="mt-1 space-y-1">{(byDay.get(day) ?? []).map((id) => chip(id, past))}</div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {pool && (
        <div data-pool className={`mt-3 rounded-2xl p-3 transition ${t.box} ${over === "pool" ? "ring-2 ring-white" : ""}`}>
          <div className={`text-xs ${t.sub}`}>{unplaced.length ? `Noch nicht im Plan (${unplaced.length}): in den Kalender ziehen` : "Alle Sets sind im Plan. Zieh eines hierher, um es herauszunehmen."}</div>
          <div className="mt-2 flex flex-wrap gap-1.5">{unplaced.map((d) => chip(d.id, false, true))}</div>
          {unplaced.length > 0 && Object.keys(deckDays).some((k) => deckDays[k]) && <div className={`mt-2 text-xs ${t.sub}`}>Bis du sie setzt, kommen sie mit dem Set davor dran.</div>}
        </div>
      )}
      {dragging && (
        <div className="pointer-events-none fixed z-[70] -translate-x-1/2 -translate-y-1/2 rounded-lg px-3 py-1.5 text-sm font-semibold text-white shadow-xl" style={{ left: dragging.x, top: dragging.y, backgroundImage: gradOf(dragging.id), textShadow: "0 1px 2px rgba(0,0,0,.4)" }}>
          {chipLabel(dragging.id)}
        </div>
      )}
    </div>
  );
}
