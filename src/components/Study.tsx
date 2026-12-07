"use client";
import confetti from "canvas-confetti";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CARDS } from "@/lib/plan";
import { counts, nextCard, stateOf } from "@/lib/queue";
import { answer, dayKey, previewLabel, type CardState, type Rating } from "@/lib/srs";
import { play } from "@/lib/sound";
import { FlashCard } from "./FlashCard";
import { api } from "@/lib/supabase";
import { Button } from "./ui";

const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));

const PRAISE = ["Stark! 💪", "Sitzt! 🎯", "Läuft bei dir 🔥", "Genau so! ✨", "Klausur, zieh dich warm an 😎", "Wissen +1 🧠"];
const COMBO = [5, 10, 20, 30, 50, 75, 100];
const DONE_LINES = [
  "Heute erledigt. Dein Zukunfts-Ich bedankt sich. 🙌",
  "Alles weggelernt! Gönn dir eine Pause, du hast sie verdient. ☕",
  "Das war's für heute. Morgen machst du genauso weiter. 🚀",
  "Kein Stapel mehr da. So sieht Vorbereitung aus. 🏆",
];

export type Session = { kind: "srs" } | { kind: "cram"; title: string; ids: string[] };

type Props = {
  session: Session;
  states: Record<string, CardState>;
  record: (cardId: string, s: CardState | null, correct: boolean, day: string) => void;
  extra: number;
  addExtra: (n: number) => void;
  onClose: () => void;
  /** Antwort eintippen, KI prüft */
  typed: boolean;
};

type Verdict = { ergebnis: "richtig" | "teilweise" | "falsch"; feedback: string };
const SUGGEST: Record<Verdict["ergebnis"], Rating> = { richtig: 3, teilweise: 2, falsch: 1 };
const VERDICT_UI = {
  richtig: { icon: "✅", label: "Richtig", cls: "bg-wiesn/25 border-wiesn" },
  teilweise: { icon: "🟡", label: "Teilweise", cls: "bg-brezn/25 border-brezn" },
  falsch: { icon: "❌", label: "Falsch", cls: "bg-hit/25 border-hit" },
} as const;

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function Study({ session, states, record, extra, addExtra, onClose, typed }: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [flipped, setFlipped] = useState(false);
  const [fling, setFling] = useState<{ dir: "left" | "right"; n: number } | null>(null);
  const pending = useRef<Rating | null>(null);
  const [done, setDone] = useState(0);
  const [right, setRight] = useState(0);
  const [combo, setCombo] = useState(0);
  const [praise, setPraise] = useState<{ text: string; n: number } | null>(null);
  const [cram, setCram] = useState<string[]>(() => (session.kind === "cram" ? shuffle(session.ids) : []));
  const cramTotal = session.kind === "cram" ? session.ids.length : 0;
  const busy = useRef(false);
  const [text, setText] = useState("");
  const [grading, setGrading] = useState(false);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [gradeError, setGradeError] = useState("");

  // Lernkarten werden mit der Zeit fällig: Uhr regelmäßig weiterdrehen
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(iv);
  }, []);

  // Nächste Karte bestimmen
  useEffect(() => {
    if (currentId) return;
    if (session.kind === "cram") {
      setCurrentId(cram[0] ?? null);
    } else {
      setCurrentId(nextCard(states, Date.now(), extra)?.id ?? null);
    }
  }, [currentId, session.kind, cram, states, extra, now]);

  const card = currentId ? CARD_BY_ID.get(currentId) ?? null : null;
  const st = card ? stateOf(states, card.id) : null;
  const c = session.kind === "srs" ? counts(states, now, extra) : null;
  const finished = !card;

  useEffect(() => {
    if (finished && done > 0) {
      play("win");
      confetti({ particleCount: 160, spread: 90, origin: { y: 0.6 }, colors: ["#FFC531", "#2ED8A3", "#1E6BFF", "#FF4D6D", "#ffffff"] });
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
        setVerdict({ ergebnis: "falsch", feedback: skip ? "Übersprungen. Schau dir die Lösung in Ruhe an." : "Keine Antwort eingegeben." });
        return flip();
      }
      setGrading(true);
      try {
        const v = await api<Verdict>("/api/grade", { front: card.front, back: card.back, answer: text.trim() });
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

  const rate = useCallback(
    (r: Rating) => {
      if (!card || !flipped || busy.current) return;
      busy.current = true;
      pending.current = r;
      setFling((f) => ({ dir: r >= 3 ? "right" : "left", n: (f?.n ?? 0) + 1 }));
    },
    [card, flipped],
  );

  const onSwipe = (dir: "left" | "right") => {
    if (!card) return;
    const r: Rating = pending.current ?? (dir === "right" ? 3 : 1);
    pending.current = null;
    const t = Date.now();
    const ok = r > 1;
    if (session.kind === "srs") {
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
    if (ok) {
      setRight((x) => x + 1);
      const nc = combo + 1;
      setCombo(nc);
      if (COMBO.includes(nc)) {
        play("perfect");
        setPraise({ text: `🔥 ${nc} in Folge!`, n: t });
        confetti({ particleCount: 60, spread: 60, origin: { y: 0.8 } });
      } else {
        play("good", { volume: 0.5 });
        if (Math.random() < 0.18) setPraise({ text: PRAISE[Math.floor(Math.random() * PRAISE.length)], n: t });
      }
    } else {
      setCombo(0);
      play("pin");
    }
    setFlipped(false);
    setText("");
    setVerdict(null);
    setGradeError("");
    setFling(null);
    setNow(t);
    setCurrentId(null);
    busy.current = false;
  };

  useEffect(() => {
    if (!praise) return;
    const tm = setTimeout(() => setPraise(null), 1300);
    return () => clearTimeout(tm);
  }, [praise]);

  // Tastatur (Laptop)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (!card) return;
      if ((e.target as HTMLElement)?.tagName === "TEXTAREA") return; // beim Tippen keine Kürzel
      if (e.key === " " || e.key === "Enter") {
        e.preventDefault();
        if (!flipped) {
          if (!typed) flip();
        }
        else rate(3);
        return;
      }
      if (!flipped) return;
      if (e.key === "ArrowLeft" || e.key === "1") rate(1);
      else if (e.key === "ArrowRight" || e.key === "3") rate(3);
      else if (session.kind === "srs" && e.key === "2") rate(2);
      else if (session.kind === "srs" && (e.key === "4" || e.key === "ArrowUp")) rate(4);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [card, flipped, flip, rate, onClose, session.kind, typed]);

  const labels = useMemo(() => {
    if (!st) return null;
    const t = now;
    return ([1, 2, 3, 4] as Rating[]).map((r) => previewLabel(st, r, t));
  }, [st, now]);

  const progress =
    session.kind === "cram"
      ? cramTotal ? 1 - cram.length / cramTotal : 1
      : c ? done / Math.max(1, done + c.newLeft + c.learn + c.review) : 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-night">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(30,107,255,0.35),transparent_60%)]" />

      {/* Kopfzeile */}
      <div className="relative mx-auto flex w-full max-w-3xl items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)]">
        <button
          onClick={onClose}
          aria-label="Schließen"
          className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-white/10 text-xl font-bold transition hover:bg-white/20 active:scale-90"
        >
          ✕
        </button>
        <div className="h-3 flex-1 overflow-hidden rounded-full bg-white/10">
          <motion.div className="h-full rounded-full bg-brezn" animate={{ width: `${Math.round(progress * 100)}%` }} transition={{ type: "spring", damping: 20 }} />
        </div>
        {c ? (
          <div className="flex shrink-0 gap-2 font-display text-lg font-extrabold tabular-nums" title="neu · lernen · fällig">
            <span className="text-isar-light">{c.newLeft}</span>
            <span className="text-hit">{c.learn}</span>
            <span className="text-wiesn">{c.review}</span>
          </div>
        ) : (
          <div className="shrink-0 font-display text-lg font-extrabold tabular-nums text-isar-light">{cram.length}</div>
        )}
      </div>
      {session.kind === "cram" && <div className="relative mt-1 text-center text-sm font-bold text-isar-light">{session.title}</div>}

      {/* Karte */}
      <div className="relative mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-4">
        <AnimatePresence>
          {praise && (
            <motion.div
              key={praise.n}
              initial={{ y: 10, opacity: 0, scale: 0.8 }}
              animate={{ y: -10, opacity: 1, scale: 1 }}
              exit={{ y: -40, opacity: 0 }}
              className="pointer-events-none absolute inset-x-0 top-0 z-10 text-center font-display text-2xl font-extrabold text-brezn drop-shadow"
            >
              {praise.text}
            </motion.div>
          )}
        </AnimatePresence>

        {card ? (
          <div className="relative min-h-[320px] flex-1">
            <FlashCard
              key={card.id + ":" + done}
              card={card}
              flipped={flipped}
              onFlip={flip}
              onSwipe={onSwipe}
              rightLabel={session.kind === "cram" ? "Gewusst" : "Gut"}
              fling={fling}
              disableFlip={typed}
            />
          </div>
        ) : (
          <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="my-auto text-center">
            <div className="text-7xl">{done > 0 ? "🏆" : "😴"}</div>
            <h2 className="mt-3 font-display text-4xl font-extrabold">{done > 0 ? "Geschafft!" : "Gerade nichts fällig"}</h2>
            <p className="mx-auto mt-2 max-w-sm text-lg font-bold text-isar-light">
              {done > 0 ? DONE_LINES[done % DONE_LINES.length] : "Alles fürs Erste erledigt. Lust auf mehr? Hol dir neue Karten."}
            </p>
            {done > 0 && (
              <p className="mt-4 font-display text-2xl font-extrabold">
                {done} Karten · {Math.round((right / done) * 100)} % gewusst
              </p>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {session.kind === "srs" && (
                <Button
                  variant="white"
                  onClick={() => {
                    addExtra(10);
                    setCurrentId(null);
                    setNow(Date.now());
                  }}
                >
                  +10 neue Karten
                </Button>
              )}
              <Button onClick={onClose}>Zur Übersicht</Button>
            </div>
          </motion.div>
        )}
      </div>

      {/* Antwort-Leiste */}
      {card && (
        <div className="relative mx-auto w-full max-w-3xl px-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
          {!flipped && typed ? (
            <div className="space-y-2">
              {gradeError && (
                <div className="rounded-2xl border-2 border-hit bg-hit/20 p-3 text-sm font-bold">
                  {gradeError}
                  <button className="ml-2 underline" onClick={() => grade(true)}>
                    Selbst bewerten
                  </button>
                </div>
              )}
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) grade();
                }}
                disabled={grading}
                rows={3}
                autoFocus
                placeholder="Deine Antwort in eigenen Worten …"
                className="input !text-base"
              />
              <div className="grid grid-cols-[1fr_2fr] gap-2">
                <Button variant="ghost" onClick={() => grade(true)} disabled={grading} silent>
                  Weiß nicht
                </Button>
                <Button variant="blue" onClick={() => grade()} disabled={grading || !text.trim()} silent>
                  {grading ? "KI prüft …" : "Prüfen ✨"}
                </Button>
              </div>
              <p className="hidden text-center text-xs font-bold text-white/40 sm:block">Strg/Cmd + Enter zum Prüfen</p>
            </div>
          ) : !flipped ? (
            <Button size="lg" variant="blue" className="w-full" onClick={flip} silent>
              Antwort zeigen
            </Button>
          ) : session.kind === "srs" && labels ? (
            <>
              {verdict && <VerdictBanner v={verdict} />}
              <div className="grid grid-cols-4 gap-2">
                {(
                  [
                    [1, "Nochmal", "danger"],
                    [2, "Schwer", "white"],
                    [3, "Gut", "green"],
                    [4, "Einfach", "blue"],
                  ] as const
                ).map(([r, label, v]) => (
                  <Button
                    key={r}
                    variant={v}
                    size="sm"
                    className={`flex-col !gap-1 !px-1 !py-3 ${verdict && SUGGEST[verdict.ergebnis] === r ? "ring-4 ring-white" : ""}`}
                    onClick={() => rate(r)}
                    silent
                  >
                    <span className="text-xs opacity-80">{labels[r - 1]}</span>
                    <span className="text-base">{label}</span>
                  </Button>
                ))}
              </div>
              <p className="mt-2 hidden text-center text-xs font-bold text-white/40 sm:block">
                Tasten: 1 Nochmal · 2 Schwer · 3 / Leertaste Gut · 4 Einfach · ← → wischen
              </p>
              <p className="mt-2 text-center text-xs font-bold text-white/40 sm:hidden">← wischen: Nochmal · Gut: wischen →</p>
            </>
          ) : (
            <div>
              {verdict && <VerdictBanner v={verdict} />}
              <div className="grid grid-cols-2 gap-3">
              <Button variant="danger" onClick={() => rate(1)} silent>
                ← Nochmal
              </Button>
              <Button variant="green" onClick={() => rate(3)} silent>
                Gewusst →
              </Button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function VerdictBanner({ v }: { v: Verdict }) {
  const ui = VERDICT_UI[v.ergebnis];
  return (
    <motion.div initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className={`mb-2 rounded-2xl border-2 p-3 ${ui.cls}`}>
      <div className="font-display text-lg font-extrabold">
        {ui.icon} {ui.label}
      </div>
      {v.feedback && <div className="text-sm font-bold text-white/90">{v.feedback}</div>}
      <div className="mt-1 text-xs font-bold text-white/60">Vorschlag ist markiert – du entscheidest.</div>
    </motion.div>
  );
}
