"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EXAM_COUNT, EXAM_SECONDS, buildExam, examKey, formatClock, gradeExam, parseExamSave, remainingMs, type ExamSave } from "@/lib/exam";
import { KIND_LABEL, type Question } from "@/lib/questions";
import { play } from "@/lib/sound";
import { dayKey } from "@/lib/srs";
import { Button as AuraButton, Ring as AuraRing } from "./ui";
import { Button as ClassicButton, Ring as ClassicRing } from "./classic/ui";

const LETTERS = ["a", "b", "c", "d"];

type Props = {
  uid: string;
  classic: boolean;
  recordQuiz: (qid: string, correct: boolean, day: string, now: number) => void;
  onClose: () => void;
};

// Zwei Optiken, eine Logik
const SKIN = {
  aura: {
    root: "bg-void text-ink",
    card: "glass",
    chip: "bg-fg/[0.08] text-ink/70",
    opt: "text-left shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.2)] hover:bg-fg/[0.08]",
    optSel: "bg-cobalt/25 shadow-[inset_0_0_0_1.5px_#4F7CFF]",
    ok: "bg-sage/25 shadow-[inset_0_0_0_1.5px_#9CC6AA]",
    bad: "bg-rose/25 shadow-[inset_0_0_0_1.5px_#F0357F]",
    muted: "text-ink/55",
    dot: "bg-fg/[0.12]",
    dotDone: "bg-cobalt text-white",
    dotCur: "ring-2 ring-ink",
    warn: "text-rose",
    title: "font-light tracking-tight",
  },
  classic: {
    root: "bg-night text-white",
    card: "cl-card",
    chip: "bg-white/10 text-white/80",
    opt: "border-2 border-white/15 bg-white/10 text-left hover:bg-white/20",
    optSel: "border-2 border-brezn bg-brezn/25",
    ok: "border-2 border-wiesn bg-wiesn/25",
    bad: "border-2 border-hit bg-hit/25",
    muted: "text-white/60",
    dot: "bg-white/10",
    dotDone: "bg-isar text-white",
    dotCur: "ring-2 ring-brezn",
    warn: "text-hit",
    title: "font-display font-extrabold",
  },
} as const;

function loadSave(uid: string): ExamSave | null {
  try {
    return parseExamSave(localStorage.getItem(examKey(uid)), Date.now());
  } catch {
    return null;
  }
}
function clearSave(uid: string) {
  try {
    localStorage.removeItem(examKey(uid));
  } catch {}
}

export function Exam({ uid, classic, recordQuiz, onClose }: Props) {
  const s = classic ? SKIN.classic : SKIN.aura;
  const Button = classic ? ClassicButton : AuraButton;
  const Ring = classic ? ClassicRing : AuraRing;

  // Laufenden Stand wiederherstellen, sonst neue Klausur ziehen
  const [saved] = useState(() => loadSave(uid));
  const [questions, setQuestions] = useState<Question[]>(() => saved?.questions ?? buildExam());
  const [answers, setAnswers] = useState<(number | null)[]>(() => saved?.answers ?? Array(EXAM_COUNT).fill(null));
  const [i, setI] = useState(() => saved?.i ?? 0);
  const [deadline, setDeadline] = useState(() => saved?.deadline ?? Date.now() + EXAM_SECONDS * 1000);
  const [now, setNow] = useState(() => Date.now());
  const [done, setDone] = useState(false);
  const [confirm, setConfirm] = useState<null | "submit" | "quit">(null);
  const scroller = useRef<HTMLDivElement>(null);
  const q = questions[i];

  const left = remainingMs(deadline, now);
  const answered = answers.filter((a) => a !== null).length;
  const grade = useMemo(() => gradeExam(questions, answers), [questions, answers]);

  // Stand laufend sichern, damit ein Reload die Klausur nicht verliert
  useEffect(() => {
    if (done) return;
    const s: ExamSave = { v: 1, questions, answers, i, deadline };
    try {
      localStorage.setItem(examKey(uid), JSON.stringify(s));
    } catch {}
  }, [uid, done, questions, answers, i, deadline]);

  const submit = useCallback(() => {
    if (done) return;
    clearSave(uid);
    const t = Date.now();
    questions.forEach((qq, k) => {
      const a = answers[k];
      if (a !== null && a !== undefined) recordQuiz(qq.id, a === qq.ans, dayKey(), t);
    });
    setConfirm(null);
    setDone(true);
    play(gradeExam(questions, answers).passed ? "win" : "lose");
  }, [done, uid, questions, answers, recordQuiz]);

  // Timer über Deadline: bleibt genau, auch wenn der Tab gedrosselt wird
  useEffect(() => {
    if (done) return;
    const iv = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(iv);
  }, [done]);
  useEffect(() => {
    if (!done && left <= 0) submit();
  }, [left, done, submit]);
  useEffect(() => {
    if (!done && left > 0 && left <= 10_000) play("tick");
  }, [left, done]);

  const close = useCallback(() => {
    clearSave(uid);
    onClose();
  }, [uid, onClose]);

  const pick = useCallback(
    (idx: number) => {
      if (done || idx >= q.opts.length) return;
      setAnswers((a) => a.map((v, k) => (k === i ? (v === idx ? null : idx) : v)));
    },
    [done, q, i],
  );
  const go = useCallback((n: number) => {
    setI(Math.max(0, Math.min(EXAM_COUNT - 1, n)));
    scroller.current?.scrollTo({ top: 0 });
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setConfirm((c) => (done ? (close(), null) : c ? null : "quit"));
      if (done || confirm) return;
      const k = e.key.toLowerCase();
      const idx = LETTERS.indexOf(k) >= 0 ? LETTERS.indexOf(k) : ["1", "2", "3", "4"].indexOf(k);
      if (idx >= 0) pick(idx);
      else if (e.key === "ArrowRight") go(i + 1);
      else if (e.key === "ArrowLeft") go(i - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [done, confirm, pick, go, i, close]);

  const restart = (qs: Question[]) => {
    setQuestions(qs);
    setAnswers(Array(qs.length).fill(null));
    setI(0);
    setDeadline(Date.now() + EXAM_SECONDS * 1000);
    setNow(Date.now());
    setDone(false);
  };

  const urgent = left <= 5 * 60_000;
  const clock = (
    <span className={`font-medium tabular-nums ${urgent ? s.warn : ""}`} aria-label="Restzeit">
      {formatClock(left)}
    </span>
  );

  return (
    <div className={`fixed inset-0 z-50 flex flex-col ${s.root}`}>
      <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)] lg:max-w-5xl">
        <Button variant="ghost" size="sm" silent onClick={() => (done ? close() : setConfirm("quit"))}>
          {done ? "Schließen" : "Abbrechen"}
        </Button>
        <div className="flex-1 text-center text-sm">
          {done ? "Probeklausur beendet" : `Frage ${i + 1} / ${EXAM_COUNT} · ${answered} beantwortet`}
        </div>
        {!done && <div className="text-xl">{clock}</div>}
      </div>

      <div ref={scroller} className="mx-auto flex w-full max-w-3xl flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-4 lg:max-w-5xl">
        {!done ? (
          <>
            <div className={`${s.card} p-5 sm:p-7`}>
              <h2 className={`answer text-xl leading-snug sm:text-2xl ${s.title}`} dangerouslySetInnerHTML={{ __html: q.q }} />
              {/figure|graph|chart|diagram/i.test(q.q) && <p className={`mt-2 text-sm ${s.muted}`}>Hinweis: Die Abbildung aus der Klausur fehlt hier.</p>}
            </div>
            <div className="mt-3 grid gap-2.5">
              {q.opts.map((o, idx) => (
                <button
                  key={idx}
                  onClick={() => pick(idx)}
                  className={`flex items-start gap-3 rounded-2xl p-3.5 text-base leading-snug transition active:scale-[0.99] sm:text-lg ${answers[i] === idx ? s.optSel : s.opt}`}
                >
                  <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full text-sm font-medium ${answers[i] === idx ? s.dotDone : s.dot}`}>{LETTERS[idx]}</span>
                  <span className="pt-0.5">{o}</span>
                </button>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-1.5" aria-label="Fragenübersicht">
              {questions.map((_, k) => (
                <button
                  key={k}
                  onClick={() => go(k)}
                  className={`grid h-8 w-8 place-items-center rounded-full text-xs tabular-nums transition ${answers[k] !== null ? s.dotDone : s.dot} ${k === i ? s.dotCur : ""}`}
                >
                  {k + 1}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div>
            <div className="flex flex-col items-center py-4 text-center">
              <Ring value={grade.pct / 100} size={150} stroke={14}>
                <div>
                  <div className="text-5xl font-light leading-none tabular-nums">{grade.pct}%</div>
                  <div className={`text-sm ${s.muted}`}>
                    {grade.correct} von {grade.total}
                  </div>
                </div>
              </Ring>
              <h2 className={`mt-3 text-3xl ${s.title}`}>{grade.passed ? "Bestanden" : "Noch nicht bestanden"}</h2>
              <p className={`mt-1 text-sm ${s.muted}`}>
                {grade.correct} richtig · {grade.wrong} falsch · {grade.open} offen · Zeit {formatClock(EXAM_SECONDS * 1000 - left)}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {grade.wrong + grade.open > 0 && (
                  <Button
                    variant="danger"
                    onClick={() => restart(questions.filter((qq, k) => answers[k] !== qq.ans))}
                  >
                    {grade.wrong + grade.open} falsche/offene nochmal
                  </Button>
                )}
                <Button variant="white" onClick={() => restart(buildExam())}>
                  Neue Klausur
                </Button>
                <Button onClick={close}>Zur Übersicht</Button>
              </div>
            </div>
            <ol className="mt-4 grid gap-3">
              {questions.map((qq, k) => {
                const a = answers[k];
                return (
                  <li key={qq.id} className={`${s.card} p-4`}>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`rounded-full px-2.5 py-1 ${s.chip}`}>{k + 1}</span>
                      <span className={`rounded-full px-2.5 py-1 ${s.chip}`}>{KIND_LABEL[qq.kind]}</span>
                      <span className={a === qq.ans ? "text-sage" : s.warn}>{a === null ? "offen" : a === qq.ans ? "richtig" : "falsch"}</span>
                    </div>
                    <div className="answer mt-2 text-lg leading-snug" dangerouslySetInnerHTML={{ __html: qq.q }} />
                    <div className="mt-2 grid gap-1.5">
                      {qq.opts.map((o, idx) => (
                        <div key={idx} className={`rounded-xl px-3 py-2 text-sm ${idx === qq.ans ? s.ok : idx === a ? s.bad : ""}`}>
                          <b>{LETTERS[idx]})</b> {o}
                        </div>
                      ))}
                    </div>
                    {qq.why && <div className={`answer mt-2 text-sm ${s.muted}`} dangerouslySetInnerHTML={{ __html: qq.why }} />}
                    {qq.src && <div className={`mt-1 text-xs ${s.muted}`}>Quelle: {qq.src}</div>}
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </div>

      {!done && (
        <div className="mx-auto flex w-full max-w-3xl items-center gap-3 px-4 pb-[max(env(safe-area-inset-bottom),1rem)] lg:max-w-5xl">
          <Button variant="ghost" disabled={i === 0} onClick={() => go(i - 1)} silent>
            ← Zurück
          </Button>
          <Button variant="ghost" disabled={i === EXAM_COUNT - 1} onClick={() => go(i + 1)} silent>
            Weiter →
          </Button>
          <div className="flex-1" />
          <Button variant="primary" onClick={() => setConfirm("submit")}>
            Abgeben
          </Button>
        </div>
      )}

      {confirm && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/60 p-4">
          <div className={`${s.card} w-full max-w-sm bg-black/80 p-6 text-center`}>
            <h3 className={`text-2xl ${s.title}`}>{confirm === "submit" ? "Klausur abgeben?" : "Klausur abbrechen?"}</h3>
            <p className={`mt-2 text-sm ${s.muted}`}>
              {confirm === "submit"
                ? answered < EXAM_COUNT
                  ? `${EXAM_COUNT - answered} Fragen sind noch offen. Danach kannst du nichts mehr ändern.`
                  : "Danach kannst du nichts mehr ändern."
                : "Dein Fortschritt in dieser Klausur geht verloren und nichts wird gewertet."}
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <Button variant="ghost" onClick={() => setConfirm(null)}>
                Zurück
              </Button>
              {confirm === "submit" ? (
                <Button variant="primary" onClick={submit}>
                  Abgeben
                </Button>
              ) : (
                <Button variant="danger" onClick={close}>
                  Abbrechen
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
