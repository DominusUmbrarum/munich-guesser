"use client";
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { KINDS, KIND_LABEL, buildQuiz, type Kind, type QStat, type Question, type QuizConfig } from "@/lib/questions";
import { play } from "@/lib/sound";
import { dayKey } from "@/lib/srs";
import { ExplainableHtml, WhyButton, questionTarget } from "../AiExplain";
import { QuestionLabels } from "../QuestionLabels";
import { Button, Ring } from "./ui";

const LETTERS = ["a", "b", "c", "d"];
const COMBO = [3, 5, 10, 15, 20];

type Props = {
  config: QuizConfig;
  stats: Record<string, QStat>;
  recordQuiz: (qid: string, correct: boolean, day: string, now: number) => void;
  onClose: () => void;
};

export function Quiz({ config, stats, recordQuiz, onClose }: Props) {
  // Beim Start einmal ziehen; „Falsche nochmal“ ersetzt die Liste
  const [list, setList] = useState<Question[]>(() => buildQuiz(config, stats));
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [results, setResults] = useState<{ q: Question; ok: boolean; pick: number }[]>([]);
  const [combo, setCombo] = useState(0);
  const [praise, setPraise] = useState<{ text: string; n: number } | null>(null);
  const q = list[i] as Question | undefined;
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
        confetti({ particleCount: 60, spread: 60, origin: { y: 0.8 } });
        if (COMBO.includes(nc)) {
          play("perfect");
          setPraise({ text: `🔥 ${nc} richtig in Folge!`, n: Date.now() });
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
      if (picked === null) {
        const idx = LETTERS.indexOf(k) >= 0 ? LETTERS.indexOf(k) : ["1", "2", "3", "4"].indexOf(k);
        if (idx >= 0) choose(idx);
      } else if (e.key === "Enter" || e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        next();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [q, picked, choose, next, onClose]);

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
    setCombo(0);
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-night">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(30,107,255,0.35),transparent_60%)]" />

      <div className="relative mx-auto flex w-full max-w-3xl lg:max-w-5xl items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <button
          onClick={onClose}
          aria-label="Schließen"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 text-xl font-bold transition hover:bg-white/20 active:scale-90"
        >
          ✕
        </button>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
          <motion.div
            className="h-full rounded-full bg-brezn"
            animate={{ width: `${list.length ? Math.round((Math.min(i + (picked !== null ? 1 : 0), list.length) / list.length) * 100) : 0}%` }}
            transition={{ type: "spring", damping: 20 }}
          />
        </div>
        <div className="shrink-0 font-display text-lg font-extrabold tabular-nums">
          <span className="text-wiesn">{correct}</span>
          <span className="text-white/40"> / </span>
          <span className="text-isar-light">{list.length}</span>
        </div>
      </div>

      <div ref={scroller} className="relative mx-auto flex w-full max-w-3xl lg:max-w-5xl flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4">
        <AnimatePresence>
          {praise && (
            <motion.div
              key={praise.n}
              initial={{ y: 10, opacity: 0, scale: 0.8 }}
              animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -40, opacity: 0 }}
              className="pointer-events-none fixed inset-x-0 top-16 z-10 text-center font-display text-2xl font-extrabold text-brezn drop-shadow"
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
              <span className={`cl-chip ${q.kind === "exam" ? "bg-hit text-white" : "bg-isar text-white"}`}>{KIND_LABEL[q.kind]}</span>
              <span className="cl-chip bg-white/10 text-white/80">{q.topic === "g" ? (q.sub && q.kind !== "neu" ? `Gast: ${q.sub}` : "Gastvorträge") : `Woche ${q.topic.slice(1)}`}</span>
              <span className="ml-auto text-sm font-bold text-white/50">
                {i + 1}/{list.length}
              </span>
            </div>
            {q.kind === "neu" && (
              <div className="mt-2">
                <QuestionLabels q={q} skin="classic" />
              </div>
            )}

            <div className="cl-card mt-3 p-5 sm:p-7">
              <ExplainableHtml as="h2" skin="classic" target={questionTarget(q)} html={q.q} highlight={false} className="answer font-display text-xl font-extrabold leading-snug sm:text-2xl" />
              {/figure|graph|chart|diagram/i.test(q.q) && (
                <p className="mt-2 rounded-xl bg-brezn/30 px-3 py-1.5 text-sm font-bold">Hinweis: Die Abbildung aus der Klausur fehlt hier, die Antwort steht trotzdem in der Erklärung.</p>
              )}
            </div>

            <div className="mt-3 grid gap-2.5">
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
                    className={`flex items-start gap-3 rounded-2xl border-2 p-3.5 text-left text-base font-bold leading-snug transition-colors sm:text-lg ${
                      state === "idle"
                        ? "border-white/15 bg-white/10 hover:bg-white/20 active:bg-white/25"
                        : state === "right"
                          ? "border-wiesn bg-wiesn/25"
                          : state === "wrong"
                            ? "border-hit bg-hit/25"
                            : "border-white/5 bg-white/5 opacity-50"
                    }`}
                  >
                    <span
                      className={`grid h-8 w-8 shrink-0 place-items-center rounded-full font-display text-lg font-extrabold ${
                        state === "right" ? "bg-wiesn text-night" : state === "wrong" ? "bg-hit text-white" : "bg-white/15"
                      }`}
                    >
                      {state === "right" ? "✓" : state === "wrong" ? "✕" : LETTERS[idx]}
                    </span>
                    <span className="pt-0.5">{o}</span>
                  </motion.button>
                );
              })}
            </div>

            {picked !== null && (
              <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-3 rounded-2xl bg-white p-4 text-night">
                <div className="font-display text-lg font-extrabold">{picked === q.ans ? "Richtig! 🎯" : `Falsch. Richtig ist ${LETTERS[q.ans]})`}</div>
                {q.why && <ExplainableHtml skin="classic" target={questionTarget(q)} html={q.why} className="answer mt-1 font-semibold" />}
                {q.src && <div className="mt-2 text-xs font-bold text-night/50">Quelle: {q.src}</div>}
                <WhyButton skin="classic" target={questionTarget(q)} pick={picked} />
              </motion.div>
            )}
            <div className="h-3 shrink-0" />
          </motion.div>
        ) : (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="my-auto text-center">
            {results.length === 0 ? (
              <>
                <div className="text-7xl">🤷</div>
                <h2 className="mt-3 font-display text-3xl font-extrabold">Keine Fragen dazu</h2>
                <p className="mx-auto mt-2 max-w-sm font-bold text-isar-light">Für diese Auswahl gibt es keine (offenen) Fragen. Ändere Thema, Art oder Fokus.</p>
              </>
            ) : (
              <>
                <div className="flex justify-center">
                  <Ring value={pct / 100} size={150} stroke={14}>
                    <div>
                      <div className="font-display text-5xl font-extrabold leading-none">{pct}%</div>
                      <div className="text-sm font-bold text-white/60">
                        {correct} von {results.length}
                      </div>
                    </div>
                  </Ring>
                </div>
                <h2 className="mt-3 font-display text-4xl font-extrabold">{pct >= 90 ? "Überragend! 🏆" : pct >= 70 ? "Stark! 💪" : pct >= 50 ? "Solide, weiter so 👍" : "Dranbleiben, das sitzt bald 🌱"}</h2>
                {config.kinds.length > 1 && (
                  <p className="mt-2 text-sm font-bold text-isar-light">
                    {KINDS.filter((k) => byKind[k][1] > 0).map((k) => `${KIND_LABEL[k]}: ${byKind[k][0]}/${byKind[k][1]}`).join(" · ")}
                  </p>
                )}
              </>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {wrong.length > 0 && (
                <Button variant="danger" onClick={() => again(wrong.map((w) => w.q))}>
                  {wrong.length} falsche nochmal
                </Button>
              )}
              {results.length > 0 && (
                <Button variant="white" onClick={() => again(buildQuiz(config, stats))}>
                  Neue Runde
                </Button>
              )}
              <Button onClick={onClose}>Zur Übersicht</Button>
            </div>
          </motion.div>
        )}
      </div>

      {q && (
        <div className="relative mx-auto w-full max-w-3xl lg:max-w-5xl px-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
          {picked !== null ? (
            <Button size="lg" variant={picked === q.ans ? "green" : "primary"} className="w-full" onClick={next} silent>
              {i + 1 >= list.length ? "Ergebnis ansehen" : "Weiter"} →
            </Button>
          ) : (
            <p className="py-3 text-center text-xs font-bold text-white/40">
              <span className="hidden sm:inline">Tasten a–d oder 1–4 · danach Enter für weiter</span>
              <span className="sm:hidden">Antwort antippen · danach wischen oder „Weiter“</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}
