"use client";
import { cardTags } from "@/lib/tags";
import { AnimatePresence, motion } from "framer-motion";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ratingFor, type Verdict } from "@/lib/grade";
import { CARDS, deckRange, planFor } from "@/lib/plan";
import { SectionBar } from "@/components/SectionBar";
import { sectionOf } from "@/lib/priority";
import { counts, dueInfo, nextCard, nextDueText, stateOf, type Focus } from "@/lib/queue";
import { play } from "@/lib/sound";
import { answer, dayKey, previewLabel, type CardState, type Rating } from "@/lib/srs";
import { api } from "@/lib/supabase";
import { DeleteHint } from "@/components/DeleteHint";
import { CORNER, FlashCard } from "./FlashCard";
import { Button } from "./ui";

const CARD_BY_ID = new Map(CARDS.map((c) => [c.id, c]));

const PRAISE = ["Stark! 💪", "Sitzt! 🎯", "Läuft bei dir 🔥", "Genau so! ✨", "Klausur, zieh dich warm an 😎", "Wissen +1 🧠"];
const DONE_LINES = [
  "Heute erledigt. Dein Zukunfts-Ich bedankt sich. 🙌",
  "Alles weggelernt! Gönn dir eine Pause, du hast sie verdient. ☕",
  "Das war's für heute. Morgen machst du genauso weiter. 🚀",
  "Kein Stapel mehr da. So sieht Vorbereitung aus. 🏆",
];
const W = "max-w-3xl xl:max-w-4xl"; // Breite von Kopfzeile, Karte und Leiste
const AUTO_MS = 4500; // so lange kann man die KI-Bewertung ansehen/ändern, bevor sie übernommen wird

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
};

const VERDICT_UI = {
  richtig: { icon: "✅", label: "Richtig", color: "#2ED8A3" },
  teilweise: { icon: "🟡", label: "Teilweise richtig", color: "#FFC531" },
  falsch: { icon: "❌", label: "Falsch", color: "#FF4D6D" },
} as const;

function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function Study({ session, states, record, removeCard, extra, addExtra, onClose, typed, autoRate }: Props) {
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
  const [paused, setPaused] = useState(false); // Auto-Übernahme der KI-Bewertung angehalten
  const suggest = verdict && autoRate && !preview ? ratingFor(verdict) : null;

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
  const st = card ? stateOf(states, card.id) : null;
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
        const v = await api<Verdict>("/api/grade", { front: card.front, back: card.back, answer: text.trim() });
        setVerdict(v);
        setPaused(false);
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
      setPaused(true);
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
    setFlipped(false);
    setText("");
    setVerdict(null);
    setGradeError("");
    setPaused(false);
    setHover(null);
    setFling(null);
    setNow(t);
    setCurrentId(null);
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
    setPaused(false);
    setHover(null);
    setFling(null);
    setCurrentId(null);
  };

  // KI hat bewertet: nach kurzer Zeit automatisch übernehmen (sofern nicht angehalten/geändert)
  useEffect(() => {
    if (!verdict || !suggest || paused || !flipped) return;
    const tm = setTimeout(() => rate(suggest), AUTO_MS);
    return () => clearTimeout(tm);
  }, [verdict, suggest, paused, flipped, rate]);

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
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-night">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(30,107,255,0.35),transparent_60%)]" />

      {/* Kopfzeile */}
      <div className={`relative mx-auto flex w-full ${W} items-center gap-3 px-4 pt-[max(env(safe-area-inset-top),0.75rem)]`}>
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
      {c && card && !preview && <SectionBar current={sectionOf(card, st!)} counts={c} classic />}
      {session.title && <div className="relative mt-1 text-center text-sm font-bold text-isar-light">{session.title}</div>}
      {card && !preview && <DeleteHint classic />}

      {/* Ecken oben: Nochmal ↖ · Einfach ↗ */}
      {card && (
        <div className={`relative mx-auto mt-3 flex w-full ${W} justify-between px-4 xl:pointer-events-none xl:absolute xl:inset-x-8 xl:top-24 xl:mx-0 xl:mt-0 xl:w-auto xl:max-w-none xl:px-0 ${showCorners ? "" : "invisible"}`}>
          <Corner r={1} label={labels?.[0]} active={hover === 1} suggested={suggest === 1} onPick={rate} />
          <Corner r={4} label={labels?.[3]} active={hover === 4} suggested={suggest === 4} onPick={rate} />
        </div>
      )}

      {/* Karte */}
      <div className={`relative mx-auto flex w-full ${W} flex-1 flex-col px-4 py-3`}>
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
          <div className="relative min-h-[300px] flex-1">
            <FlashCard
              key={card.id + ":" + done}
              card={card}
              flipped={flipped}
              onFlip={flip}
              onCommit={commit}
              onHover={setHover}
              onGrab={() => setPaused(true)}
              onDelete={deleteCard}
              fling={fling}
              disableFlip={typed}
              suggest={suggest}
              tags={cardTags(card, st)}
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
                {preview ? `${done} Karten angesehen` : `${done} Karten · ${Math.round((right / done) * 100)} % gewusst`}
              </p>
            )}
            {nextDue && nextDueText(nextDue, now) && (
              <p className="mt-2 text-sm font-bold text-white/60">{nextDueText(nextDue, now)}</p>
            )}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              {session.kind === "srs" && !focus && (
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

      {/* Ecken unten: Schwer ↙ · Gut ↘ */}
      {card && (
        <div className={`relative mx-auto mb-2 flex w-full ${W} justify-between px-4 xl:pointer-events-none xl:absolute xl:inset-x-8 xl:bottom-8 xl:mx-0 xl:mb-0 xl:w-auto xl:max-w-none xl:px-0 ${showCorners ? "" : "invisible"}`}>
          <Corner r={2} label={labels?.[1]} active={hover === 2} suggested={suggest === 2} onPick={rate} />
          <Corner r={3} label={labels?.[2]} active={hover === 3} suggested={suggest === 3} onPick={rate} />
        </div>
      )}

      {/* Untere Leiste */}
      {card && (
        <div className={`relative mx-auto w-full ${W} px-4 pb-[max(env(safe-area-inset-bottom),1rem)]`}>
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
                className="cl-input !text-base"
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
          ) : verdict ? (
            <VerdictPanel v={verdict} suggest={suggest} paused={paused} onPause={() => setPaused(true)} onCommit={() => rate(suggest ?? 3)} preview={preview} />
          ) : preview ? (
            <Button size="lg" variant="green" className="w-full" onClick={() => rate(3)} silent>
              Weiter
            </Button>
          ) : (
            <p className="py-2 text-center text-xs font-bold text-white/50">
              <span className="hidden sm:inline">Karte in eine Ecke ziehen oder Ecke anklicken · Tasten 1–4 · Leertaste = Gut</span>
              <span className="sm:hidden">Zieh die Karte in eine Ecke – oder tippe eine Ecke an</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** Eine der vier Ecken: zeigt die Bewertung samt nächstem Termin und ist antippbar. */
function Corner({ r, label, active, suggested, onPick }: { r: Rating; label?: string; active: boolean; suggested: boolean; onPick: (r: Rating) => void }) {
  const cfg = CORNER[r];
  const left = cfg.vec[0] < 0;
  return (
    <motion.button
      onClick={() => onPick(r)}
      animate={{ scale: active ? 1.15 : suggested ? [1, 1.1, 1] : 1, opacity: active || suggested ? 1 : 0.75 }}
      transition={suggested && !active ? { repeat: Infinity, duration: 1.1 } : { type: "spring", stiffness: 500, damping: 20 }}
      style={{ background: cfg.color, boxShadow: active || suggested ? `0 0 22px ${cfg.color}` : undefined }}
      className={`flex items-center gap-2 rounded-full px-4 py-2 font-display text-base font-extrabold leading-none text-night xl:pointer-events-auto ${left ? "" : "flex-row-reverse"}`}
    >
      <span className="text-xl">{cfg.arrow}</span>
      <span className="text-left">
        {cfg.name}
        {label ? <span className="block text-[11px] font-bold opacity-70">{label}</span> : null}
      </span>
      {suggested && <span className="rounded-full bg-night px-2 py-0.5 text-[10px] text-white">KI</span>}
    </motion.button>
  );
}

/** KI-Urteil: Trefferquote als Balken, Feedback, Countdown bis zur automatischen Übernahme. */
function VerdictPanel({ v, suggest, paused, onPause, onCommit, preview }: { v: Verdict; suggest: Rating | null; paused: boolean; onPause: () => void; onCommit: () => void; preview: boolean }) {
  const ui = VERDICT_UI[v.ergebnis];
  const target = suggest ? CORNER[suggest] : null;
  return (
    <motion.div initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-3xl border-2 bg-night-2/90 p-3" style={{ borderColor: ui.color }}>
      <div className="flex items-baseline justify-between gap-2">
        <div className="font-display text-lg font-extrabold">
          {ui.icon} {ui.label}
        </div>
        <div className="font-display text-2xl font-extrabold tabular-nums" style={{ color: ui.color }}>
          {v.score} %
        </div>
      </div>
      <div className="mt-1 h-3 overflow-hidden rounded-full bg-white/10">
        <motion.div
          className="h-full rounded-full"
          style={{ background: `linear-gradient(90deg, #FF4D6D, #FFC531 50%, #2ED8A3)`, backgroundSize: "100vw 100%" }}
          initial={{ width: 0 }}
          animate={{ width: `${Math.max(4, v.score)}%` }}
          transition={{ type: "spring", damping: 18, delay: 0.1 }}
        />
      </div>
      {v.feedback && <p className="mt-2 text-sm font-bold text-white/90">{v.feedback}</p>}
      {target ? (
        <>
        <div className="mt-2 flex items-center gap-2">
          <span className="rounded-full px-3 py-1 text-sm font-extrabold text-night" style={{ background: target.color }}>
            {target.arrow} {target.name}
          </span>
          <span className="min-w-0 flex-1 text-xs font-bold text-white/60">
            {paused ? "Angehalten – zieh die Karte oder tippe eine Ecke." : "wird gleich übernommen – zieh die Karte, um zu ändern"}
          </span>
        </div>
        {!paused && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <motion.div className="h-full rounded-full bg-white/70" initial={{ width: "100%" }} animate={{ width: "0%" }} transition={{ duration: AUTO_MS / 1000, ease: "linear" }} />
          </div>
        )}
        <div className="mt-2 grid grid-cols-[1fr_2fr] gap-2">
          <Button variant="ghost" size="sm" onClick={onPause} disabled={paused} silent>
            ✋ Ändern
          </Button>
          <Button variant="green" size="sm" onClick={onCommit} silent>
            Weiter →
          </Button>
        </div>
        </>
      ) : (
        preview ? (
          <Button size="sm" variant="green" className="mt-2 w-full" onClick={onCommit} silent>
            Weiter
          </Button>
        ) : (
        <p className="mt-2 text-xs font-bold text-white/60">
          <span className="hidden sm:inline">Wähle jetzt selbst: Karte in eine Ecke ziehen oder Ecke anklicken · Tasten 1–4</span>
          <span className="sm:hidden">Wähle selbst: Zieh die Karte in eine Ecke oder tippe eine Ecke an.</span>
        </p>
        )
      )}
    </motion.div>
  );
}
