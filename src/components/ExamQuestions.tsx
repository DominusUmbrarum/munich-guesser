"use client";
import confetti from "canvas-confetti";
import { motion, useReducedMotion } from "framer-motion";
import { forwardRef, useRef, useState } from "react";
import { KIND_LABEL, type Question } from "@/lib/questions";
import type { Card } from "@/lib/plan";
import { play } from "@/lib/sound";
import { ExplainableHtml, WhyButton, questionTarget } from "./AiExplain";
import { QuestionLabels } from "./QuestionLabels";
import { Button, Icon } from "./ui";
import { activeFlag, type Flag, type FlagRef } from "@/lib/flags";
import { FlagControl, FlagDot, type FlagPick } from "./Flag";

const LETTERS = ["a", "b", "c", "d"];
const EXAMLIKE = new Set(["exam", "alt", "neu"]);

/** Knopf auf der Rückseite der Karte, neben „Erklär mir das“. */
export function ExamButton({ count, onClick }: { count: number; onClick: () => void }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="inline-flex h-10 items-center gap-2 rounded-full bg-fg/[0.08] pl-4 pr-2 text-sm font-medium text-ink shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.14)] hover:bg-fg/[0.13]"
    >
      Prüfungsfragen anzeigen
      <span className="grid h-6 min-w-6 place-items-center rounded-full bg-marker px-1.5 text-xs font-semibold tabular-nums text-[#0B0B0D]">{count}</span>
    </button>
  );
}

/**
 * Bereich unter der Karte: alle Prüfungsfragen, die das Wissen dieser Karte abfragen, direkt zum Beantworten.
 * Nutzt die ganze Bildschirmbreite: Frage links, Antworten rechts; auf dem Handy untereinander.
 */
export function ExamQuestions({
  card,
  questions,
  onBack,
  onAnswer,
  flags = {},
  setFlag,
}: {
  card: Card;
  questions: Question[];
  onBack: () => void;
  onAnswer?: (qid: string, correct: boolean) => void;
  flags?: Record<string, Flag>;
  setFlag?: (ref: FlagRef, p: FlagPick) => void;
}) {
  const [picks, setPicks] = useState<Record<string, number>>({});
  // Übersprungen: zählt nicht, bleibt aber beantwortbar (Antworten hebt das Überspringen auf)
  const [skipped, setSkipped] = useState<Record<string, true>>({});
  const rows = useRef<(HTMLElement | null)[]>([]);
  const answered = questions.filter((q) => picks[q.id] !== undefined);
  const right = answered.filter((q) => picks[q.id] === q.ans).length;
  const open = (q: Question) => picks[q.id] === undefined && !skipped[q.id];
  const skippedN = questions.filter((q) => picks[q.id] === undefined && skipped[q.id]).length;
  const allDone = !questions.some(open);

  const choose = (q: Question, idx: number) => {
    if (picks[q.id] !== undefined || idx >= q.opts.length) return;
    const ok = idx === q.ans;
    setPicks((p) => ({ ...p, [q.id]: idx }));
    setSkipped(({ [q.id]: _, ...rest }) => rest);
    onAnswer?.(q.id, ok);
    if (ok) {
      play("good");
      const r = rows.current[questions.indexOf(q)]?.getBoundingClientRect();
      confetti({
        particleCount: 30,
        spread: 50,
        scalar: 0.7,
        origin: r ? { x: (r.left + r.width * 0.7) / window.innerWidth, y: Math.min(0.9, (r.top + r.height / 2) / window.innerHeight) } : { y: 0.8 },
        colors: ["#F3F0EA", "#9CC6AA", "#E9E64A"],
        zIndex: 60,
      });
    } else play("pin");
  };

  const nextOpenAfterSkip = (from: number, qid: string) => {
    const order = [...questions.keys()].map((k) => (from + 1 + k) % questions.length);
    const i = order.find((k) => questions[k].id !== qid && open(questions[k]));
    const el = i !== undefined ? rows.current[i] : null;
    if (!el) return;
    el.scrollIntoView({ block: "start", behavior: "smooth" });
    el.focus({ preventScroll: true });
  };

  /** Zur nächsten offenen Frage springen (nach der aktuellen, sonst von vorn). */
  const nextOpen = (from: number) => {
    const order = [...questions.keys()].map((k) => (from + 1 + k) % questions.length);
    const i = order.find((k) => open(questions[k]));
    const el = i !== undefined ? rows.current[i] : null;
    if (!el) return;
    el.scrollIntoView({ block: "start", behavior: "smooth" });
    el.focus({ preventScroll: true });
  };

  return (
    <section data-exams aria-labelledby="exam-heading" className="relative min-h-[100dvh] rounded-t-[2.5rem] bg-void-2 shadow-[0_-1px_0_rgb(var(--fg)/0.1),0_-30px_60px_-30px_rgb(0_0_0/0.6)]">
      {/* Kopfzeile bleibt beim Scrollen oben: zurück zur Karte + Stand */}
      <div className="sticky top-0 z-10 rounded-t-[2.5rem] bg-void-2/85 backdrop-blur-xl">
        <div className="flex items-center gap-4 px-4 py-4 sm:px-8 xl:px-12">
          <button
            onClick={onBack}
            aria-label="Zur Karte"
            className="glass-btn flex h-11 w-11 shrink-0 items-center justify-center gap-2 rounded-full text-sm font-medium text-ink transition hover:bg-fg/10 active:scale-95 sm:w-auto sm:pl-3 sm:pr-4"
          >
            <Icon name="up" size={18} />
            <span className="hidden sm:inline">Zur Karte</span>
          </button>
          <div className="min-w-0 flex-1">
            <h2 id="exam-heading"  className="truncate text-lg font-light tracking-tight sm:text-xl">
              <span className="sm:hidden">Prüfungsfragen</span>
              <span className="hidden sm:inline">Prüfungsfragen zu dieser Karte</span>
            </h2>
            <div className="truncate text-sm text-ink/55" dangerouslySetInnerHTML={{ __html: card.front }} />
          </div>
          <Score questions={questions} picks={picks} skipped={skipped} right={right} />
        </div>
        <div className="h-px bg-fg/10" />
      </div>

      <div className="flex flex-col gap-4 px-4 pb-[max(env(safe-area-inset-bottom),2rem)] pt-5 sm:gap-5 sm:px-8 xl:px-12">
        {questions.map((q, i) => (
          <QuestionRow
            key={q.id}
            ref={(el) => {
              rows.current[i] = el;
            }}
            q={q}
            pick={picks[q.id]}
            onPick={(idx) => choose(q, idx)}
            onNext={!allDone && picks[q.id] !== undefined ? () => nextOpen(i) : undefined}
            skipped={!!skipped[q.id]}
            onSkip={() => {
              const now = !skipped[q.id];
              setSkipped(({ [q.id]: _, ...rest }) => (now ? { ...rest, [q.id]: true } : rest));
              if (now) {
                play("tick", { rate: 0.9, volume: 0.5 });
                // erst nach dem Neuzeichnen weiter, damit die übersprungene Frage nicht mehr als offen gilt
                requestAnimationFrame(() => nextOpenAfterSkip(i, q.id));
              }
            }}
            flag={activeFlag(flags[`q:${q.id}`])}
            onFlag={setFlag ? (p) => setFlag(`q:${q.id}`, p) : undefined}
          />
        ))}

        {allDone && (
          <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="flex flex-col items-start gap-4 px-1 py-6 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-2xl font-light tracking-tight">
              {answered.length === 0
                ? "Alle Fragen übersprungen. Du kannst sie jederzeit noch beantworten."
                : right === questions.length
                  ? "Alles richtig. Die Karte sitzt auch in der Klausur."
                  : right === answered.length
                    ? `${right} von ${answered.length} richtig, ${skippedN} übersprungen.`
                    : `${right} von ${answered.length} richtig${skippedN ? `, ${skippedN} übersprungen` : ""}. Schau dir die Karte noch einmal an.`}
            </p>
            <Button variant="white" onClick={onBack} trailing={<Icon name="up" size={16} />}>
              Zurück zur Karte
            </Button>
          </motion.div>
        )}
        <p className="hidden text-center text-xs text-ink/45 lg:block">Frage anklicken oder mit Tab auswählen · Tasten a–d antworten · S überspringt · Enter springt zur nächsten offenen Frage</p>
      </div>
    </section>
  );
}

/** Ein Punkt pro Frage: grün richtig, rot falsch, leer offen. */
function Score({ questions, picks, skipped, right }: { questions: Question[]; picks: Record<string, number>; skipped: Record<string, true>; right: number }) {
  const n = Object.keys(picks).length;
  const s = questions.filter((q) => picks[q.id] === undefined && skipped[q.id]).length;
  return (
    <div className="flex shrink-0 flex-col items-end gap-1.5" aria-live="polite">
      <div className="flex gap-1.5">
        {questions.map((q) => {
          const p = picks[q.id];
          const cls = p === undefined ? (skipped[q.id] ? "scale-[0.55] bg-fg/40" : "shadow-[inset_0_0_0_1.5px_rgb(var(--fg)/0.3)]") : p === q.ans ? "bg-sage shadow-[0_0_8px_#9CC6AA]" : "bg-rose shadow-[0_0_8px_#F0357F]";
          return <span key={q.id} className={`h-2.5 w-2.5 rounded-full transition-colors ${cls}`} />;
        })}
      </div>
      <span className="text-xs tabular-nums text-ink/60">{n === 0 ? (s ? `${s} übersprungen` : `${questions.length} offen`) : `${right} von ${n} richtig${s ? ` · ${s} übersprungen` : ""}`}</span>
    </div>
  );
}

type RowProps = {
  q: Question;
  pick: number | undefined;
  onPick: (idx: number) => void;
  onNext?: () => void;
  skipped: boolean;
  onSkip: () => void;
  flag: Flag | null;
  onFlag?: (p: FlagPick) => void;
};

const QuestionRow = forwardRef<HTMLElement, RowProps>(function QuestionRow({ q, pick, onPick, onNext, skipped, onSkip, flag, onFlag }, ref) {
  const calm = useReducedMotion();
  const done = pick !== undefined;
  const ok = pick === q.ans;
  return (
    <article
      ref={ref}
      tabIndex={0}
      aria-label={`Prüfungsfrage: ${q.q.replace(/<[^>]+>/g, "")}`}
      onKeyDown={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey) return;
        const self = e.target === e.currentTarget; // Enter/Leertaste auf Knöpfen innerhalb bleiben deren Klick
        const k = e.key.toLowerCase();
        const idx = LETTERS.indexOf(k) >= 0 ? LETTERS.indexOf(k) : ["1", "2", "3", "4"].indexOf(k);
        if (!done && idx >= 0) {
          e.preventDefault();
          onPick(idx);
        } else if (self && !done && k === "s") {
          e.preventDefault();
          onSkip();
        } else if (self && done && e.key === "Enter" && onNext) {
          e.preventDefault();
          onNext();
        }
      }}
      className="tile scroll-mt-24 p-5 sm:p-7 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10 xl:p-9"
      style={done ? { boxShadow: `inset 0 0 0 1.5px ${ok ? "#9CC6AA66" : "#F0357F66"}, var(--tile-edge)` } : undefined}
    >
      <FlagDot flag={flag} className="right-5 top-6 sm:right-7 sm:top-8 xl:right-9 xl:top-10" />
      {/* Frage */}
      <div className={`pr-6 transition-opacity ${skipped ? "opacity-50" : ""}`}>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full px-3 py-1 text-sm font-medium ${EXAMLIKE.has(q.kind) ? "bg-marker text-[#0B0B0D]" : "bg-fg/10 text-ink/85"}`}>{KIND_LABEL[q.kind]}</span>
          {q.topic === "g" && q.sub && q.kind !== "neu" && <span className="chip">Gast: {q.sub.replace(/^Guest Lectures - /, "")}</span>}
          {skipped && !done && <span className="chip">Übersprungen</span>}
        </div>
        {q.kind === "neu" && (
          <div className="mt-2">
            <QuestionLabels q={q} />
          </div>
        )}
        <ExplainableHtml as="h2" target={questionTarget(q)} html={q.q} highlight={false} className="answer mt-4 text-xl font-light leading-snug tracking-tight sm:text-2xl xl:text-[1.75rem]" />
        {/figure|graph|chart|diagram/i.test(q.q) && (
          <p className="mt-4 rounded-2xl bg-fg/[0.06] px-4 py-2 text-sm text-marker-ink">Hinweis: Die Abbildung aus der Klausur fehlt hier, die Antwort steht trotzdem in der Erklärung.</p>
        )}
      </div>

      {/* Antworten + Auflösung */}
      <div className="mt-5 flex flex-col gap-3 lg:mt-0">
        <div className={`grid gap-2 transition-opacity 2xl:grid-cols-2 ${skipped && !done ? "opacity-50 hover:opacity-100 focus-within:opacity-100" : ""}`}>
          {q.opts.map((o, idx) => {
            const state = !done ? "idle" : idx === q.ans ? "right" : idx === pick ? "wrong" : "dim";
            return (
              <motion.button
                key={idx}
                disabled={done}
                onClick={() => onPick(idx)}
                whileTap={!done && !calm ? { scale: 0.98 } : undefined}
                animate={calm ? {} : state === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : state === "right" ? { scale: [1, 1.02, 1] } : {}}
                className={`flex items-center gap-3.5 rounded-[1.75rem] p-3 pr-5 text-left text-base leading-snug transition-colors ${
                  state === "idle"
                    ? "bg-fg/[0.07] shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.1)] hover:bg-fg/[0.13]"
                    : state === "right"
                      ? "bg-sage/25 shadow-[inset_0_0_0_1.5px_#9CC6AA,0_0_32px_rgba(156,198,170,0.2)]"
                      : state === "wrong"
                        ? "bg-rose/25 shadow-[inset_0_0_0_1.5px_#F0357F,0_0_32px_rgba(240,53,127,0.2)]"
                        : "bg-fg/[0.03] opacity-45"
                }`}
              >
                <span
                  className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-sm font-medium ${
                    state === "right" ? "bg-sage text-void" : state === "wrong" ? "bg-rose text-void" : "text-ink/70 shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.2)]"
                  }`}
                >
                  {state === "right" ? <Icon name="check" size={16} /> : state === "wrong" ? <Icon name="close" size={14} /> : LETTERS[idx]}
                </span>
                <span className="py-1">{o}</span>
              </motion.button>
            );
          })}
        </div>

        {!done && (
          <div className="flex flex-wrap items-center gap-2" data-ai>
            <button
              type="button"
              onClick={onSkip}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-fg/[0.08] pl-4 pr-3 text-sm font-medium text-ink shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.14)] hover:bg-fg/[0.13]"
            >
              {skipped ? "Doch beantworten" : "Überspringen"}
              {!skipped && <Icon name="skip" size={16} className="text-ink/70" />}
            </button>
            {onFlag && <FlagControl kind="question" flag={flag} onPick={onFlag} />}
          </div>
        )}

        {done && (
          <motion.div initial={calm ? false : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-3xl bg-fg/[0.05] p-5 shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.08)]">
            <div className="flex items-center gap-2.5 text-lg font-light tracking-tight">
              <span className={`h-2.5 w-2.5 rounded-full ${ok ? "bg-sage shadow-[0_0_10px_#9CC6AA]" : "bg-rose shadow-[0_0_10px_#F0357F]"}`} />
              {ok ? "Richtig" : `Falsch. Richtig ist ${LETTERS[q.ans]})`}
            </div>
            {q.why && <ExplainableHtml target={questionTarget(q)} html={q.why} className="answer mt-2 text-ink/85" />}
            {q.src && <div className="mt-3 text-xs text-ink/50">Quelle: {q.src}</div>}
            <WhyButton
              target={questionTarget(q)}
              pick={pick}
              extra={
                <>
                  {onNext && (
                    <button onClick={onNext} className="inline-flex h-10 items-center gap-2 rounded-full px-4 text-sm font-medium text-ink/80 hover:bg-fg/[0.08] hover:text-ink">
                      Nächste offene Frage
                      <Icon name="down" size={16} />
                    </button>
                  )}
                  {onFlag && <FlagControl kind="question" flag={flag} onPick={onFlag} />}
                </>
              }
            />
          </motion.div>
        )}
      </div>
    </article>
  );
});
