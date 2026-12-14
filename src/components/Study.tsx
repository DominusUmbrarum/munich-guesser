"use client";
import { cardTags } from "@/lib/tags";
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform, type MotionValue } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ratingFor, type Verdict } from "@/lib/grade";
import { CARDS, deckRange, deckTones, planFor } from "@/lib/plan";
import { SectionBar } from "@/components/SectionBar";
import { sectionOf } from "@/lib/priority";
import { counts, dueInfo, nextCard, nextDueText, stateOf, type Focus } from "@/lib/queue";
import { play } from "@/lib/sound";
import { answer, dayKey, previewLabel, type CardState, type Rating } from "@/lib/srs";
import { api } from "@/lib/supabase";
import { DeleteHint } from "@/components/DeleteHint";
import { relatedQuestions } from "@/lib/related";
import { activeFlag, flagGroups, type Flag, type FlagRef } from "@/lib/flags";
import type { FlagPick } from "./Flag";
import { ExamQuestions } from "./ExamQuestions";
import { CORNER, FlashCard, THRESHOLD, cornerAt } from "./FlashCard";
import { Button, DotNumber, Icon } from "./ui";
import { useVoiceInput } from "@/lib/speech/useVoiceInput";
import { MicButton, VoiceStatus } from "./Voice";

const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));

const PRAISE = ["Stark!", "Sitzt.", "Läuft bei dir", "Genau so", "Klausur, zieh dich warm an", "Wissen +1"];
const DONE_LINES = [
  "Heute erledigt. Dein Zukunfts-Ich bedankt sich.",
  "Alles weggelernt. Gönn dir eine Pause, du hast sie verdient.",
  "Das war's für heute. Morgen machst du genauso weiter.",
  "Kein Stapel mehr da. So sieht Vorbereitung aus.",
];
const W = "max-w-3xl xl:max-w-4xl"; // Breite von Kopfzeile, Karte und Leiste

/** `preview`: Karten nur ansehen, ohne Bewertung, ohne Wiederholung, ohne Timer, nichts wird gespeichert (zählt nicht fürs Leaderboard). `day`: beim Lernplan-Tag mit diesem Datum starten (neue Karten aus dessen Bereich statt Tagesziel). */
export type Session = { kind: "srs"; day?: string; deck?: string; title?: string } | { kind: "cram"; title: string; ids: string[]; preview?: boolean };

type Props = {
  session: Session;
  states: Record<string, CardState>;
  record: (cardId: string, s: CardState | null, correct: boolean, day: string) => void;
  removeCard: (cardId: string) => void;
  extra: number;
  addExtra: (n: number) => void;
  onClose: () => void;
  /** Antwort eintippen, KI prüft */
  typed: boolean;
  /** KI wählt die Ecke und übernimmt sie automatisch (sonst nur Prüfung + Feedback) */
  autoRate: boolean;
  /** Antworten auf Prüfungsfragen unter der Karte zählen wie im Quiz */
  recordQuiz?: (qid: string, correct: boolean, day: string, now: number) => void;
  /** Eigene Markierungen (Karten `c:…`, Prüfungsfragen `q:…`) */
  flags?: Record<string, Flag>;
  setFlag?: (ref: FlagRef, p: FlagPick) => void;
};

const VERDICT_UI = {
  richtig: { label: "Richtig", color: "#9CC6AA" },
  teilweise: { label: "Teilweise richtig", color: "#E8B923" },
  falsch: { label: "Falsch", color: "#F0357F" },
} as const;

/**
 * Hintergrund-Ecke, die sich einfärbt, je weiter die Karte dorthin gezogen wird.
 * Liest die Position der Karte direkt aus den Bewegungswerten, ohne die Seite neu zu zeichnen.
 */
function CornerGlow({ r, x, y }: { r: Rating; x: MotionValue<number>; y: MotionValue<number> }) {
  const raw = useTransform([x, y], ([a, b]: number[]) => (cornerAt(a, b, 14) === r ? Math.min(1, Math.hypot(a, b) / (THRESHOLD * 1.5)) : 0));
  const opacity = useSpring(raw, { stiffness: 240, damping: 30 });
  const { vec, color } = CORNER[r];
  const at = `${vec[0] < 0 ? 0 : 100}% ${vec[1] < 0 ? 0 : 100}%`;
  return <motion.div className="absolute inset-0" style={{ opacity, background: `radial-gradient(115% 100% at ${at}, ${color}f2 0%, ${color}77 40%, transparent 78%)` }} />;
}

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function Study({ session, states, record, removeCard, extra, addExtra, onClose, typed, autoRate, recordQuiz, flags = {}, setFlag }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [fling, setFling] = useState<{ rating: Rating; n: number } | null>(null);
  const [hover, setHover] = useState<Rating | null>(null);
  const [done, setDone] = useState(0);
  const [right, setRight] = useState(0);
  const [praise, setPraise] = useState<{ text: string; n: number } | null>(null);
  const [cram, setCram] = useState<string[]>(() => {
    if (session.kind !== "cram") return [];
    const ids = session.ids.filter((id) => !states[id]?.deleted);
    return session.preview ? ids : shuffle(ids);
  });
  const cramTotal = session.kind === "cram" ? session.ids.length : 0;
  const preview = session.kind === "cram" && !!session.preview;
  const focus = useMemo<Focus | undefined>(() => {
    // Wochen-Set: nur Karten dieses Stapels (neue, lernende, fällige), alles mit dem normalen Anki-Ablauf
    const r = session.kind === "srs" && session.deck ? deckRange(session.deck) : undefined;
    if (r) return { from: r.from, to: r.to, only: true };
    const p = session.kind === "srs" && session.day ? planFor(session.day) : undefined;
    return p && p.newCards > 0 ? { from: p.from, to: p.to } : undefined;
  }, [session]);
  const busy = useRef(false);
  const [text, setText] = useState("");
  const [grading, setGrading] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [gradeError, setGradeError] = useState("");
  const x = useMotionValue(0); // Position der Karte: auch der Hintergrund liest sie
  const y = useMotionValue(0);
  const suggest = verdict && autoRate && !preview ? ratingFor(verdict) : null;
  // Prüfungsfragen zur Karte: erscheinen unter der Lernfläche, die Seite wird dann scrollbar
  const page = useRef<HTMLDivElement>(null);
  const [examsOpen, setExamsOpen] = useState(false);
  const scrolledDown = () => !!page.current && page.current.scrollTop > window.innerHeight * 0.4;
  const toCard = () => page.current?.scrollTo({ top: 0, behavior: "smooth" });
  const closeExams = () => {
    setExamsOpen(false);
    page.current?.scrollTo({ top: 0 });
  };

  // Lernkarten werden mit der Zeit fällig: Uhr regelmäßig weiterdrehen
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(iv);
  }, []);

  // Nächste Karte bestimmen
  useEffect(() => {
    if (currentId) return;
    if (session.kind === "cram") setCurrentId(cram[0] ?? null);
    else setCurrentId(nextCard(states, Date.now(), extra, undefined, focus)?.id ?? null);
  }, [currentId, session.kind, cram, states, extra, now, focus]);

  const card = currentId ? CARD_BY_ID.get(currentId) ?? null : null;
  const related = useMemo(() => (card ? relatedQuestions(card.id) : []), [card]);
  // Spracheingabe (Whisper lokal im Browser): Text wird angehängt, nicht überschrieben
  const voice = useVoiceInput((t) => setText((prev) => (prev.trim() ? `${prev.trimEnd()} ${t}` : t)));
  const { cancel: cancelVoice } = voice;
  useEffect(() => cancelVoice(), [currentId, flipped, cancelVoice]); // Kartenwechsel/Umdrehen: Aufnahme verwerfen
  const openExams = () => {
    setExamsOpen(true);
    requestAnimationFrame(() => {
      const el = page.current?.querySelector<HTMLElement>("[data-exams]");
      if (el) page.current!.scrollTo({ top: el.offsetTop, behavior: "smooth" });
    });
  };
  const st = card ? stateOf(states, card.id) : null;
  const cardFlag = card ? activeFlag(flags[`c:${card.id}`]) : null;
  const groups = useMemo(() => flagGroups(flags, "c", (id) => !CARD_BY_ID.has(id) || !!states[id]?.deleted), [flags, states]);
  const c = session.kind === "srs" ? counts(states, now, extra, focus) : null;
  const finished = !card;
  // Wann es mit diesen Karten weitergeht (Anzeige am Ende der Runde)
  const nextDue = useMemo(
    () => (session.kind === "srs" && finished ? dueInfo(states, (focus?.only ? CARDS.slice(focus.from, focus.to) : CARDS).map((x) => x.id), now) : null),
    [session.kind, finished, states, focus, now],
  );

  useEffect(() => {
    if (finished && done > 0) {
      play("win");
    }
  }, [finished, done]);

  const flip = useCallback(() => {
    if (!card || flipped) return;
    play("tick", { rate: 1.3 });
    setFlipped(true);
  }, [card, flipped]);

  const grade = useCallback(
    async (skip = false) => {
      if (!card || flipped || grading) return;
      setGradeError("");
      if (skip || !text.trim()) {
        setVerdict({ ergebnis: "falsch", score: 0, feedback: skip ? "Übersprungen. Schau dir die Lösung in Ruhe an." : "Keine Antwort eingegeben." });
        return flip();
      }
      setGrading(true);
      try {
        const v = await api<Verdict>("/api/grade", { cid: card.id, answer: text.trim() });
        setVerdict(v);
        play(v.ergebnis === "richtig" ? "good" : v.ergebnis === "teilweise" ? "tick" : "pin");
        flip();
      } catch (e) {
        setGradeError(e instanceof Error ? e.message : "Prüfung fehlgeschlagen.");
      } finally {
        setGrading(false);
      }
    },
    [card, flipped, grading, text, flip],
  );

  /** Karte in die Ecke der Bewertung fliegen lassen; danach wird sie in `commit` verbucht. */
  const rate = useCallback(
    (r: Rating) => {
      if (!card || !flipped || busy.current) return;
      busy.current = true;
      setFling((f) => ({ rating: r, n: (f?.n ?? 0) + 1 }));
    },
    [card, flipped],
  );

  const commit = (r: Rating) => {
    if (!card) return;
    const t = Date.now();
    // Lernen: Schwer zählt als bestanden. Extra-Runde: nur Gut/Einfach gelten als gewusst.
    const ok = session.kind === "srs" ? r > 1 : r >= 3;
    if (preview) {
      setCram((q) => q.slice(1)); // nur ansehen: nichts speichern, nichts wiederholen
    } else if (session.kind === "srs") {
      record(card.id, answer(stateOf(states, card.id), r, t), ok, dayKey(t));
    } else {
      record(card.id, null, ok, dayKey(t));
      setCram((q) => {
        const rest = q.slice(1);
        if (ok) return rest;
        const pos = Math.min(rest.length, 4); // bald noch einmal
        return [...rest.slice(0, pos), card.id, ...rest.slice(pos)];
      });
    }
    setDone((d) => d + 1);
    if (preview) {
      play("tick", { rate: 1.1 });
    } else if (ok) {
      setRight((x) => x + 1);
      play("good", { volume: 0.5 });
      if (Math.random() < 0.18) setPraise({ text: PRAISE[Math.floor(Math.random() * PRAISE.length)], n: t });
    } else {
      play("pin");
    }
    x.set(0);
    y.set(0);
    setFlipped(false);
    setText("");
    setVerdict(null);
    setGradeError("");
    setHover(null);
    setFling(null);
    setNow(t);
    setCurrentId(null);
    closeExams();
    busy.current = false;
  };

  /** Rechtsklick auf die Karte: nach Rückfrage löschen und mit der nächsten weitermachen. */
  const deleteCard = () => {
    if (!card || busy.current) return;
    if (!window.confirm("Diese Karte löschen?\n\n" + card.front.replace(/<[^>]+>/g, ""))) return;
    removeCard(card.id);
    if (session.kind === "cram") setCram((q) => q.filter((id) => id !== card.id));
    setFlipped(false);
    setText("");
    setVerdict(null);
    setGradeError("");
    setHover(null);
    setFling(null);
    setCurrentId(null);
    closeExams();
  };

  useEffect(() => {
    if (!praise) return;
    const tm = setTimeout(() => setPraise(null), 1300);
    return () => clearTimeout(tm);
  }, [praise]);

  // Tastatur (Laptop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Unten bei den Prüfungsfragen gelten deren Tasten; Escape führt zurück zur Karte
      if (scrolledDown() || (e.target as HTMLElement)?.closest?.("[data-exams]")) {
        if (e.key === "Escape") toCard();
        return;
      }
      if (e.key === "Escape") return onClose();
      if (!card) return;
      if ((e.target as HTMLElement)?.tagName === "TEXTAREA") return; // beim Tippen keine Kürzel
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!flipped) {
          if (!typed) flip();
        } else rate(suggest ?? 3);
        return;
      }
      if (!flipped) return;
      if (e.key === "1" || e.key === "ArrowLeft") rate(1);
      else if (e.key === "2") rate(2);
      else if (e.key === "3" || e.key === "ArrowRight") rate(3);
      else if (e.key === "4" || e.key === "ArrowUp") rate(4);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, flipped, flip, rate, onClose, typed, suggest]);

  const labels = useMemo(() => {
    if (!st) return null;
    return ([1, 2, 3, 4] as Rating[]).map((r) => (session.kind === "srs" ? previewLabel(st, r, now) : ""));
  }, [st, now, session.kind]);

  const progress =
    session.kind === "cram" ? (cramTotal ? 1 - cram.length / cramTotal : 1) : c ? done / Math.max(1, done + c.newLeft + c.learn + c.review) : 0;

  const showCorners = !!card && !preview && (!typed || flipped);

  return (
    <div ref={page} className={`fixed inset-0 z-50 bg-void ${examsOpen ? "overflow-y-auto overscroll-contain" : "overflow-hidden"}`}>
    <div className="relative flex h-[100dvh] flex-col overflow-hidden">
      {card && <PageTint deck={card.deck} />}
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-10%,rgb(var(--fg)/0.09),transparent_60%)]" />
      {/* Die vier Ecken des Bildschirms färben sich, wenn die Karte dorthin gezogen wird */}
      <div aria-hidden className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ${flipped ? "opacity-100" : "opacity-0"}`}>
        {([1, 2, 3, 4] as Rating[]).map((r) => (
          <CornerGlow key={r} r={r} x={x} y={y} />
        ))}
      </div>

      {/* Kopfzeile */}
      <div className={`relative mx-auto flex w-full ${W} items-center gap-4 px-4 pt-[max(env(safe-area-inset-top),0.75rem)]`}>
        <button
          onClick={onClose}
          aria-label="Schließen"
          className="glass-btn grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink transition hover:bg-fg/10 active:scale-90"
        >
          <Icon name="close" size={18} />
        </button>
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-fg/10">
          <motion.div className="h-full rounded-full bg-ink" animate={{ width: `${Math.round(progress * 100)}%` }} transition={{ type: "spring", damping: 24 }} />
        </div>
        {c ? (
          <div className="flex shrink-0 items-center gap-3 text-sm tabular-nums" title="neu · lernen · fällig">
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-cobalt" />{c.newLeft}</span>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-rose" />{c.learn}</span>
            <span className="flex items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-sage" />{c.review}</span>
          </div>
        ) : (
          <div className="shrink-0 text-sm tabular-nums text-ink/70">{cram.length} übrig</div>
        )}
      </div>
      {c && card && !preview ? (
        <SectionBar current={sectionOf(card, st!)} counts={c} flags={groups} flag={cardFlag} />
      ) : (
        card && <SectionBar flags={groups} flag={cardFlag} />
      )}
      {session.title && <div className="relative mt-2 text-center text-sm text-ink/55">{session.title}</div>}
      {card && !preview && <DeleteHint />}

      {/* Ecken oben: Nochmal ↖ · Einfach ↗ */}
      {card && (
        <div className={`relative z-20 mx-auto mt-3 flex w-full ${W} justify-between px-4 xl:pointer-events-none xl:absolute xl:inset-x-8 xl:top-24 xl:mx-0 xl:mt-0 xl:w-auto xl:max-w-none xl:px-0 ${showCorners ? "" : "invisible"}`}>
          <Corner x={x} y={y} r={1} label={labels?.[0]} active={hover === 1} suggested={suggest === 1} onPick={rate} />
          <Corner x={x} y={y} r={4} label={labels?.[3]} active={hover === 4} suggested={suggest === 4} onPick={rate} />
        </div>
      )}

      {/* Karte */}
      <div className={`relative mx-auto flex w-full ${W} flex-1 flex-col px-4 py-3`}>
        <AnimatePresence>
          {praise && (
            <motion.div
              key={praise.n}
              initial={{ y: 10, opacity: 0 }}
              animate={{ y: -6, opacity: 1 }}
              exit={{ y: -30, opacity: 0 }}
              className="pointer-events-none absolute inset-x-0 top-0 z-10 text-center text-2xl font-light tracking-tight text-marker-ink drop-shadow"
            >
              {praise.text}
            </motion.div>
          )}
        </AnimatePresence>

        {card ? (
          <div className="relative min-h-[300px] flex-1">
            <FlashCard
              x={x}
              y={y}
              key={card.id + ":" + done}
              card={card}
              flipped={flipped}
              onFlip={flip}
              onCommit={commit}
              onHover={setHover}
              onGrab={() => {}}
              onDelete={deleteCard}
              fling={fling}
              disableFlip={typed}
              suggest={suggest}
              tags={cardTags(card, st)}
              exams={related.length}
              onExams={openExams}
              flag={cardFlag}
              onFlag={setFlag ? (p) => setFlag(`c:${card.id}`, p) : undefined}
            />
          </div>
        ) : (
          <motion.div initial={{ scale: 0.95, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="my-auto flex flex-col items-center text-center">
            <DotNumber text={done > 0 ? "✓" : "0"} pitch={14} />
            <h2 className="mt-8 text-4xl font-light tracking-tight">{done > 0 ? "Geschafft" : "Gerade nichts fällig"}</h2>
            <p className="mx-auto mt-3 max-w-sm text-lg text-ink/70">{done > 0 ? DONE_LINES[done % DONE_LINES.length] : "Alles fürs Erste erledigt. Lust auf mehr? Hol dir neue Karten."}</p>
            {done > 0 && (
              <p className="mt-5 text-xl font-light tabular-nums">
                {preview ? `${done} Karten angesehen` : `${done} Karten, ${Math.round((right / done) * 100)} % gewusst`}
              </p>
            )}
            {nextDue && nextDueText(nextDue, now) && (
              <p className="mt-2 text-sm text-ink/60">{nextDueText(nextDue, now)}</p>
            )}
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              {session.kind === "srs" && !focus && (
                <Button
                  variant="white"
                  trailing={<Icon name="plus" size={16} />}
                  onClick={() => {
                    addExtra(10);
                    setCurrentId(null);
                    setNow(Date.now());
                  }}
                >
                  10 neue Karten
                </Button>
              )}
              <Button onClick={onClose} trailing>
                Zur Übersicht
              </Button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Ecken unten: Schwer ↙ · Gut ↘ */}
      {card && (
        <div className={`relative z-20 mx-auto mb-2 flex w-full ${W} justify-between px-4 xl:pointer-events-none xl:absolute xl:inset-x-8 xl:bottom-8 xl:mx-0 xl:mb-0 xl:w-auto xl:max-w-none xl:px-0 ${showCorners ? "" : "invisible"}`}>
          <Corner x={x} y={y} r={2} label={labels?.[1]} active={hover === 2} suggested={suggest === 2} onPick={rate} />
          <Corner x={x} y={y} r={3} label={labels?.[2]} active={hover === 3} suggested={suggest === 3} onPick={rate} />
        </div>
      )}

      {/* Untere Leiste */}
      {card && (
        <div className={`relative mx-auto w-full ${W} px-4 pb-[max(env(safe-area-inset-bottom),1rem)]`}>
          {!flipped && typed ? (
            <div className="space-y-2">
              {gradeError && (
                <div className="rounded-3xl bg-rose/15 p-4 text-sm text-rose-ink">
                  {gradeError}
                  <button className="ml-2 underline underline-offset-4" onClick={() => grade(true)}>
                    Selbst bewerten
                  </button>
                </div>
              )}
              <div className="relative">
                <textarea
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) grade();
                  }}
                  disabled={grading}
                  rows={3}
                  autoFocus
                  aria-label="Deine Antwort"
                  placeholder="Deine Antwort in eigenen Worten …"
                  className="input block !pr-16 !text-base"
                />
                <div className="absolute bottom-2 right-2">
                  <MicButton voice={voice} disabled={grading} />
                </div>
              </div>
              <VoiceStatus voice={voice} />
              <div className="grid grid-cols-[1fr_2fr] gap-2">
                <Button variant="ghost" onClick={() => grade(true)} disabled={grading} silent>
                  Weiß nicht
                </Button>
                <Button variant="blue" onClick={() => grade()} disabled={grading || !text.trim()} silent trailing className="justify-between">
                  {grading ? "KI prüft …" : "Prüfen"}
                </Button>
              </div>
              <p className="hidden text-center text-xs text-ink/40 sm:block">Strg/Cmd + Enter zum Prüfen</p>
            </div>
          ) : !flipped ? null : verdict ? (
            <VerdictPanel v={verdict} suggest={suggest} onCommit={() => rate(suggest ?? 3)} preview={preview} />
          ) : preview ? (
            <Button variant="green" onClick={() => rate(3)} silent trailing className="w-full justify-between">
              Weiter
            </Button>
          ) : (
            <p className="py-2 text-center text-xs text-ink/50">
              <span className="hidden sm:inline">Karte in eine Ecke ziehen oder Ecke anklicken · Tasten 1–4 · Leertaste = Gut</span>
              <span className="sm:hidden">Zieh die Karte in eine Ecke oder tippe eine Ecke an</span>
            </p>
          )}
        </div>
      )}
    </div>
    {examsOpen && card && related.length > 0 && (
      <ExamQuestions
        key={card.id}
        card={card}
        questions={related}
        onBack={toCard}
        onAnswer={preview || !recordQuiz ? undefined : (qid, ok) => recordQuiz(qid, ok, dayKey(), Date.now())}
        flags={flags}
        setFlag={setFlag}
      />
    )}
    </div>
  );
}

/** Eine der vier Ecken: zeigt die Bewertung samt nächstem Termin und ist antippbar. */
function Corner({ r, x, y, label, active, suggested, onPick }: { r: Rating; x: MotionValue<number>; y: MotionValue<number>; label?: string; active: boolean; suggested: boolean; onPick: (r: Rating) => void }) {
  const cfg = CORNER[r];
  const left = cfg.vec[0] < 0;
  const calm = useReducedMotion();
  // Je näher die Karte dieser Ecke kommt, desto stärker füllt sich das Glas mit ihrer Farbe (bis 85 %); beim Einrasten ganz
  const near = useTransform([x, y], ([a, b]: number[]) => (cornerAt(a, b, 14) === r ? Math.min(0.85, Math.hypot(a, b) / (THRESHOLD * 1.6)) : 0));
  const fill = useSpring(near, { stiffness: 260, damping: 30 });
  return (
    <motion.button
      onClick={() => onPick(r)}
      animate={{ scale: calm ? 1 : active ? 1.1 : suggested ? [1, 1.06, 1] : 1 }}
      transition={suggested && !active && !calm ? { repeat: Infinity, duration: 1.4 } : { type: "spring", stiffness: 400, damping: 26 }}
      style={{
        ...(active ? { color: "#0B0B0D", textShadow: "none", boxShadow: `0 0 36px ${cfg.color}99, inset 0 1px 0 rgba(255,255,255,0.6)` } : suggested ? { boxShadow: `inset 0 0 0 1.5px ${cfg.color}, 0 0 24px ${cfg.color}66` } : undefined),
      }}
      className={`glass-btn flex items-center gap-2.5 rounded-full px-5 py-3 transition-colors xl:pointer-events-auto ${left ? "" : "flex-row-reverse"}`}
    >
      <motion.span aria-hidden className="absolute inset-0 -z-10 rounded-[inherit]" style={{ background: cfg.color, opacity: active ? 1 : fill }} />
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: active ? "#0B0B0D" : cfg.color, boxShadow: active ? undefined : `0 0 8px ${cfg.color}` }} />
      <span className={`text-sm font-medium leading-tight ${left ? "text-left" : "text-right"}`}>
        {cfg.name}
        {label ? <span className="block text-[11px] font-normal opacity-60">{label}</span> : null}
      </span>
      {suggested && <span className="rounded-full bg-ink px-2 py-0.5 text-[10px] font-medium text-void">KI</span>}
    </motion.button>
  );
}

/** KI-Urteil: Trefferquote als Punktzahl, Feedback. */
function VerdictPanel({ v, suggest, onCommit, preview }: { v: Verdict; suggest: Rating | null; onCommit: () => void; preview: boolean }) {
  const ui = VERDICT_UI[v.ergebnis];
  const target = suggest ? CORNER[suggest] : null;
  return (
    <motion.div initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="glass !bg-void-2/80 p-4" style={{ boxShadow: `inset 0 0 0 1.5px ${ui.color}88, 0 0 40px ${ui.color}22` }}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-lg font-light tracking-tight">
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: ui.color, boxShadow: `0 0 10px ${ui.color}` }} />
          {ui.label}
        </div>
        <DotNumber text={`${v.score}%`} pitch={4} color={ui.color} />
      </div>
      <div className="mt-3 h-1 overflow-hidden rounded-full bg-fg/10">
        <motion.div className="h-full rounded-full" style={{ background: ui.color }} initial={{ width: 0 }} animate={{ width: `${Math.max(4, v.score)}%` }} transition={{ type: "spring", damping: 24, delay: 0.1 }} />
      </div>
      {v.feedback && <p className="mt-3 text-sm leading-relaxed text-ink/85">{v.feedback}</p>}
      {target ? (
        <>
          <div className="mt-3 flex items-center gap-2.5">
            <span className="inline-flex items-center gap-2 rounded-full bg-fg/10 py-1 pl-2.5 pr-3.5 text-sm font-medium">
              <span className="h-2 w-2 rounded-full" style={{ background: target.color }} />
              {target.name}
            </span>
            <span className="min-w-0 flex-1 text-xs text-ink/55">Zieh die Karte oder tippe eine Ecke, um zu ändern.</span>
          </div>
          <div className="mt-3 grid grid-cols-1 gap-2">
            <Button variant="green" size="sm" onClick={onCommit} silent trailing className="justify-between">
              Weiter
            </Button>
          </div>
        </>
      ) : (
        preview ? (
          <Button variant="green" size="sm" onClick={onCommit} silent trailing className="mt-3 w-full justify-between">
            Weiter
          </Button>
        ) : (
        <p className="mt-3 text-xs text-ink/55">
          <span className="hidden sm:inline">Wähle jetzt selbst: Karte in eine Ecke ziehen oder Ecke anklicken · Tasten 1–4</span>
          <span className="sm:hidden">Wähle selbst: Zieh die Karte in eine Ecke oder tippe eine Ecke an.</span>
        </p>
        )
      )}
    </motion.div>
  );
}

/** Leichter Verlauf im Seitenhintergrund in der Farbe des Stapels der aktuellen Karte. */
function PageTint({ deck }: { deck: string }) {
  const [tone, counter] = deckTones(deck);
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0 -z-10 transition-opacity duration-700"
      style={{ background: `radial-gradient(60% 50% at 70% 32%, ${tone}22, transparent 72%), radial-gradient(50% 45% at 15% 95%, ${counter}10, transparent 72%)` }}
    />
  );
}
