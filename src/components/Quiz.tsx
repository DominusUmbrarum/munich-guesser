"use client";
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KINDS, KIND_LABEL, buildQuiz, type Kind, type QStat, type Question, type QuizConfig } from "@/lib/questions";
import { play } from "@/lib/sound";
import { dayKey } from "@/lib/srs";
import { ExplainableHtml, WhyButton, questionTarget } from "./AiExplain";
import { QuestionLabels } from "./QuestionLabels";
import { Button, DotNumber, Icon, Ring } from "./ui";
import { activeFlag, type Flag, type FlagRef } from "@/lib/flags";
import { FlagControl, FlagDot, type FlagPick } from "./Flag";

const LETTERS = ["a", "b", "c", "d"];
const COMBO = [3, 5, 10, 15, 20];

type Props = {
  config: QuizConfig;
  stats: Record<string, QStat>;
  recordQuiz: (qid: string, correct: boolean, day: string, now: number) => void;
  onClose: () => void;
  flags?: Record<string, Flag>;
  setFlag?: (ref: FlagRef, p: FlagPick) => void;
};

export function Quiz({ config, stats, recordQuiz, onClose, flags = {}, setFlag }: Props) {
  // Beim Start einmal ziehen; „Falsche nochmal“ ersetzt die Liste
  const [list, setList] = useState<Question[]>(() => buildQuiz(config, stats));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<{ q: Question; ok: boolean; pick: number }[]>([]);
  // Übersprungene Fragen: zählen nicht, lassen sich am Ende nachholen
  const [skipped, setSkipped] = useState<Question[]>([]);
  const [combo, setCombo] = useState(0);
  const [praise, setPraise] = useState<{ text: string; n: number } | null>(null);
  const q = list[i] as Question | undefined;
  const qFlag = q ? activeFlag(flags[`q:${q.id}`]) : null;
  const onFlag = q && setFlag ? (p: FlagPick) => setFlag(`q:${q.id}`, p) : undefined;
  const finished = !q;
  const scroller = useRef<HTMLDivElement>(null);

  const choose = useCallback(
    (idx: number) => {
      if (!q || picked !== null || idx >= q.opts.length) return;
      const ok = idx === q.ans;
      setPicked(idx);
      setResults((r) => [...r, { q, ok, pick: idx }]);
      recordQuiz(q.id, ok, dayKey(), Date.now());
      if (ok) {
        const nc = combo + 1;
        setCombo(nc);
        confetti({ particleCount: 40, spread: 55, scalar: 0.7, origin: { y: 0.8 }, colors: ["#F3F0EA", "#9CC6AA", "#E9E64A", "#F0357F"] });
        if (COMBO.includes(nc)) {
          play("perfect");
          setPraise({ text: `${nc} richtig in Folge`, n: Date.now() });
        } else play("good");
      } else {
        setCombo(0);
        play("pin");
      }
      setTimeout(() => scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" }), 120);
    },
    [q, picked, combo, recordQuiz],
  );

  const next = useCallback(() => {
    if (picked === null) return;
    setPicked(null);
    setI((x) => x + 1);
    scroller.current?.scrollTo({ top: 0 });
  }, [picked]);

  const skip = useCallback(() => {
    if (!q || picked !== null) return;
    play("tick", { rate: 0.9, volume: 0.5 });
    setSkipped((s) => [...s, q]);
    setI((x) => x + 1);
    scroller.current?.scrollTo({ top: 0 });
  }, [q, picked]);

  useEffect(() => {
    if (!praise) return;
    const t = setTimeout(() => setPraise(null), 1400);
    return () => clearTimeout(t);
  }, [praise]);

  const correct = results.filter((r) => r.ok).length;
  const pct = results.length ? Math.round((correct / results.length) * 100) : 0;

  useEffect(() => {
    if (finished && results.length) {
      play(pct >= 60 ? "win" : "lose");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  // Tastatur (Laptop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (!q) return;
      const k = e.key.toLowerCase();
      if ((e.target as HTMLElement)?.closest?.("button, textarea, input")) return; // Knöpfe behalten ihre Tasten
      if (picked === null) {
        if (k === "s") return skip();
        const idx = LETTERS.indexOf(k) >= 0 ? LETTERS.indexOf(k) : ["1", "2", "3", "4"].indexOf(k);
        if (idx >= 0) choose(idx);
      } else if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, picked, choose, next, skip, onClose]);

  const wrong = useMemo(() => results.filter((r) => !r.ok), [results]);
  const byKind = useMemo(() => {
    const r = Object.fromEntries(KINDS.map((k) => [k, [0, 0]])) as Record<Kind, [number, number]>;
    for (const x of results) {
      r[x.q.kind][1]++;
      if (x.ok) r[x.q.kind][0]++;
    }
    return r;
  }, [results]);

  const again = (qs: Question[]) => {
    setList(qs);
    setI(0);
    setPicked(null);
    setResults([]);
    setSkipped([]);
    setCombo(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-void">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,rgba(59,91,255,0.28),transparent_60%)]" />

      <div className="relative mx-auto flex w-full max-w-3xl lg:max-w-5xl items-center gap-4 px-4 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <button
          onClick={onClose}
          aria-label="Schließen"
          className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-fg/[0.08] text-ink transition hover:bg-fg/[0.15] active:scale-90"
        >
          <Icon name="close" size={18} />
        </button>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-fg/10">
          <motion.div
            className="h-full rounded-full bg-ink"
            animate={{ width: `${list.length ? Math.round((Math.min(i + (picked !== null ? 1 : 0), list.length) / list.length) * 100) : 0}%` }}
            transition={{ type: "spring", damping: 20 }}
          />
        </div>
        <div className="shrink-0 text-sm tabular-nums">
          <span className="text-sage-ink">{correct}</span>
          <span className="text-ink/40"> von </span>
          <span>{list.length}</span>
        </div>
      </div>

      <div ref={scroller} className="relative mx-auto flex w-full max-w-3xl lg:max-w-5xl flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4">
        <AnimatePresence>
          {praise && (
            <motion.div
              key={praise.n}
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: -30, opacity: 0 }}
              className="pointer-events-none fixed inset-x-0 top-20 z-10 text-center text-2xl font-light tracking-tight text-marker-ink drop-shadow"
            >
              {praise.text}
            </motion.div>
          )}
        </AnimatePresence>

        {q ? (
          <motion.div
            key={q.id}
            initial={{ x: 60, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            drag={picked !== null ? "x" : false}
            dragDirectionLock
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.6}
            onDragEnd={(_, info) => {
              if (Math.abs(info.offset.x + info.velocity.x * 0.15) > 90) next();
            }}
            className="flex flex-1 flex-col"
          >
            <div className="flex flex-wrap items-center gap-2">
              <span className={`rounded-full px-3 py-1 text-sm font-medium ${q.kind === "exam" || q.kind === "alt" || q.kind === "neu" ? "bg-marker text-[#0B0B0D]" : "bg-fg/10 text-ink/85"}`}>{KIND_LABEL[q.kind]}</span>
              <span className="chip">{q.topic === "g" ? (q.sub && q.kind !== "neu" ? `Gast: ${q.sub.replace(/^Guest Lectures - /, "")}` : "Gastvorträge") : `Woche ${q.topic.slice(1)}`}</span>
              <span className="ml-auto text-sm tabular-nums text-ink/50">
                {i + 1}/{list.length}
              </span>
            </div>
            {q.kind === "neu" && (
              <div className="mt-2">
                <QuestionLabels q={q} />
              </div>
            )}

            <div className="mt-3 flex flex-col gap-3 lg:grid lg:grid-cols-[1fr_1.1fr] lg:items-start lg:gap-5">
            <div className="tile aura-cobalt p-6 pr-10 sm:p-8 sm:pr-12 lg:sticky lg:top-0">
              <FlagDot flag={qFlag} className="right-5 top-5 sm:right-6 sm:top-6" />
              <ExplainableHtml as="h2" target={questionTarget(q)} html={q.q} highlight={false} className="answer text-2xl font-light leading-snug tracking-tight sm:text-3xl" />
              {/figure|graph|chart|diagram/i.test(q.q) && (
                <p className="mt-4 rounded-2xl bg-shade/35 px-4 py-2 text-sm text-marker-ink backdrop-blur">Hinweis: Die Abbildung aus der Klausur fehlt hier, die Antwort steht trotzdem in der Erklärung.</p>
              )}
            </div>

            <div className="flex flex-col gap-3">
            <div className="grid gap-2">
              {q.opts.map((o, idx) => {
                const isAns = idx === q.ans;
                const state = picked === null ? "idle" : isAns ? "right" : idx === picked ? "wrong" : "dim";
                return (
                  <motion.button
                    key={idx}
                    disabled={picked !== null}
                    onClick={() => choose(idx)}
                    whileTap={picked === null ? { scale: 0.97 } : undefined}
                    animate={state === "wrong" ? { x: [0, -8, 8, -5, 5, 0] } : state === "right" ? { scale: [1, 1.03, 1] } : {}}
                    className={`flex items-center gap-3.5 rounded-[1.75rem] p-3 pr-5 text-left text-base leading-snug transition-colors sm:text-lg ${
                      state === "idle"
                        ? "bg-fg/[0.07] shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.1)] hover:bg-fg/[0.13]"
                        : state === "right"
                          ? "bg-sage/25 shadow-[inset_0_0_0_1.5px_#9CC6AA,0_0_32px_rgba(156,198,170,0.25)]"
                          : state === "wrong"
                            ? "bg-rose/25 shadow-[inset_0_0_0_1.5px_#F0357F,0_0_32px_rgba(240,53,127,0.25)]"
                            : "bg-fg/[0.03] opacity-45"
                    }`}
                  >
                    <span
                      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-base font-medium ${
                        state === "right" ? "bg-sage text-void" : state === "wrong" ? "bg-rose text-void" : "text-ink/70 shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.2)]"
                      }`}
                    >
                      {state === "right" ? <Icon name="check" size={18} /> : state === "wrong" ? <Icon name="close" size={16} /> : LETTERS[idx]}
                    </span>
                    <span className="py-1">{o}</span>
                  </motion.button>
                );
              })}
            </div>

            {picked === null && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={skip}
                  className="inline-flex items-center gap-2 rounded-full bg-fg/[0.08] py-2 pl-4 pr-3 text-sm font-medium text-ink shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.14)] hover:bg-fg/[0.13]"
                >
                  Überspringen
                  <Icon name="skip" size={16} className="text-ink/70" />
                </button>
                {onFlag && <FlagControl kind="question" flag={qFlag} onPick={onFlag} />}
              </div>
            )}

            {picked !== null && (
              <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="glass p-5">
                <div className="flex items-center gap-2.5 text-lg font-light tracking-tight">
                  <span className={`h-2.5 w-2.5 rounded-full ${picked === q.ans ? "bg-sage shadow-[0_0_10px_#9CC6AA]" : "bg-rose shadow-[0_0_10px_#F0357F]"}`} />
                  {picked === q.ans ? "Richtig" : `Falsch. Richtig ist ${LETTERS[q.ans]})`}
                </div>
                {q.why && <ExplainableHtml target={questionTarget(q)} html={q.why} className="answer mt-2 text-ink/85" />}
                {q.src && <div className="mt-3 text-xs text-ink/50">Quelle: {q.src}</div>}
                <WhyButton target={questionTarget(q)} pick={picked} extra={onFlag && <FlagControl kind="question" flag={qFlag} onPick={onFlag} />} />
              </motion.div>
            )}
            </div>
            </div>
            <div className="h-3 shrink-0" />
          </motion.div>
        ) : (
          <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="my-auto text-center">
            {results.length === 0 && skipped.length > 0 ? (
              <>
                <div className="flex justify-center">
                  <DotNumber text={String(skipped.length)} pitch={12} />
                </div>
                <h2 className="mt-8 text-3xl font-light tracking-tight">Alles übersprungen</h2>
                <p className="mx-auto mt-3 max-w-sm text-ink/70">Keine Frage beantwortet, nichts wurde gezählt. Hol die übersprungenen Fragen nach, wenn du so weit bist.</p>
              </>
            ) : results.length === 0 ? (
              <>
                <div className="flex justify-center">
                  <DotNumber text="0" pitch={12} />
                </div>
                <h2 className="mt-8 text-3xl font-light tracking-tight">Keine Fragen dazu</h2>
                <p className="mx-auto mt-3 max-w-sm text-ink/70">Für diese Auswahl gibt es keine (offenen) Fragen. Ändere Thema, Art oder Fokus.</p>
              </>
            ) : (
              <>
                <div className="flex justify-center">
                  <Ring value={pct / 100} size={190}>
                    <div className="flex flex-col items-center gap-2">
                      <DotNumber text={`${pct}%`} pitch={pct === 100 ? 5 : 6} />
                      <div className="text-sm text-ink/60">
                        {correct} von {results.length}
                      </div>
                    </div>
                  </Ring>
                </div>
                <h2 className="mt-8 text-4xl font-light tracking-tight">{pct >= 90 ? "Überragend" : pct >= 70 ? "Stark" : pct >= 50 ? "Solide, weiter so" : "Dranbleiben, das sitzt bald"}</h2>
                {skipped.length > 0 && <p className="mt-3 text-sm text-ink/65">{skipped.length} übersprungen, zählen nicht mit</p>}
                {config.kinds.length > 1 && (
                  <p className="mt-3 text-sm text-ink/65">
                    {(Object.keys(KIND_LABEL) as Kind[]).filter((k) => byKind[k][1] > 0).map((k) => `${KIND_LABEL[k]}: ${byKind[k][0]}/${byKind[k][1]}`).join(" · ")}
                  </p>
                )}
              </>
            )}
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {wrong.length > 0 && (
                <Button variant="danger" onClick={() => again(wrong.map((w) => w.q))}>
                  {wrong.length} falsche nochmal
                </Button>
              )}
              {skipped.length > 0 && (
                <Button variant="white" onClick={() => again(skipped)}>
                  {skipped.length} übersprungene nachholen
                </Button>
              )}
              {results.length > 0 && (
                <Button variant="white" onClick={() => again(buildQuiz(config, stats))}>
                  Neue Runde
                </Button>
              )}
              <Button onClick={onClose} trailing>
                Zur Übersicht
              </Button>
            </div>
          </motion.div>
        )}
      </div>

      {q && (
        <div className="relative mx-auto w-full max-w-3xl lg:max-w-5xl px-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
          {picked !== null ? (
            <Button size="lg" variant={picked === q.ans ? "green" : "primary"} className="w-full justify-between" trailing onClick={next} silent>
              {i + 1 >= list.length ? "Ergebnis ansehen" : "Weiter"}
            </Button>
          ) : (
            <p className="py-3 text-center text-xs text-ink/45">
              <span className="hidden sm:inline">Tasten a–d oder 1–4 · S überspringt · danach Enter für weiter</span>
              <span className="sm:hidden">Antwort antippen · danach wischen oder „Weiter“</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
