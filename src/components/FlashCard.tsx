"use client";
import { animate, motion, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useRef } from "react";
import { DECK_BY_ID, deckLabel, type Card } from "@/lib/plan";

const THRESHOLD = 100;

/**
 * Karteikarte: Tippen dreht sie um. Danach wischen: rechts = gewusst, links = nochmal.
 * Nur horizontal, damit lange Antworten vertikal scrollbar bleiben.
 */
export function FlashCard({
  card,
  flipped,
  onFlip,
  onSwipe,
  leftLabel = "Nochmal",
  rightLabel = "Gut",
  fling,
  disableFlip,
}: {
  card: Card;
  flipped: boolean;
  onFlip: () => void;
  onSwipe: (dir: "left" | "right") => void;
  leftLabel?: string;
  rightLabel?: string;
  /** Von außen (Tastatur/Buttons) ausgelöstes Wegfliegen */
  fling: { dir: "left" | "right"; n: number } | null;
  /** Tipp-Modus: Karte erst nach der Prüfung umdrehen */
  disableFlip?: boolean;
}) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-300, 0, 300], [-14, 0, 14]);
  const leftOpacity = useTransform(x, [-THRESHOLD, -20], [1, 0]);
  const rightOpacity = useTransform(x, [20, THRESHOLD], [0, 1]);
  const dragged = useRef(false);
  const deck = DECK_BY_ID.get(card.deck)!;

  const flyOut = (dir: "left" | "right") => {
    const w = typeof window !== "undefined" ? window.innerWidth : 800;
    animate(x, dir === "right" ? w : -w, { duration: 0.22, ease: "easeIn" }).then(() => onSwipe(dir));
  };

  useEffect(() => {
    if (fling) flyOut(fling.dir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fling?.n]);

  return (
    <motion.div
      className="flip relative h-full w-full cursor-grab touch-pan-y active:cursor-grabbing"
      style={{ x, rotate }}
      drag={disableFlip && !flipped ? false : "x"}
      dragElastic={0.9}
      dragConstraints={{ left: 0, right: 0 }}
      dragMomentum={false}
      onDragStart={() => (dragged.current = true)}
      onDragEnd={(_, info) => {
        setTimeout(() => (dragged.current = false), 0);
        const dx = info.offset.x + info.velocity.x * 0.15;
        if (!flipped) {
          if (Math.abs(dx) > THRESHOLD) onFlip(); // erst umdrehen, dann bewerten
          return;
        }
        if (dx > THRESHOLD) flyOut("right");
        else if (dx < -THRESHOLD) flyOut("left");
      }}
      onClick={() => {
        if (!dragged.current && !flipped && !disableFlip) onFlip();
      }}
      initial={{ scale: 0.85, opacity: 0, y: 30 }}
      animate={{ scale: 1, opacity: 1, y: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 26 }}
    >
      <div className={`flip-inner ${flipped ? "is-flipped" : ""}`}>
        {/* Vorderseite */}
        <div className="flip-face card flex flex-col p-6 sm:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`chip ${deck.guest ? "bg-hit/15 text-hit" : "bg-isar-pale text-isar"}`}>{deckLabel(deck)}</span>
          </div>
          <div className="mt-2 text-xs font-extrabold uppercase tracking-wider text-night/40">{card.topic}</div>
          <div className="flex flex-1 items-center justify-center py-6">
            <h2 className="text-center font-display text-2xl font-extrabold leading-tight sm:text-4xl" dangerouslySetInnerHTML={{ __html: card.front }} />
          </div>
          <div className="text-center text-sm font-bold text-night/40">{disableFlip ? "Tippe unten deine Antwort ein" : "Tippen zum Umdrehen · Leertaste"}</div>
        </div>

        {/* Rückseite */}
        <div className="flip-face flip-back card flex flex-col overflow-hidden">
          <div className="border-b-2 border-isar-pale px-6 pb-3 pt-5 sm:px-10">
            <div className="text-xs font-extrabold uppercase tracking-wider text-night/40">{card.topic}</div>
            <div className="font-display text-lg font-extrabold leading-snug text-night/70 sm:text-xl" dangerouslySetInnerHTML={{ __html: card.front }} />
          </div>
          <div className="answer flex-1 overflow-y-auto overscroll-contain px-6 py-4 text-base font-semibold sm:px-10 sm:text-lg">
            <div dangerouslySetInnerHTML={{ __html: card.back }} />
            {card.exam && (
              <div className="mt-4 rounded-2xl bg-brezn/25 p-3 text-sm font-bold text-night sm:text-base">
                <span className="mr-1">🎯</span>
                <span className="font-extrabold">Klausur-Tipp: </span>
                <span dangerouslySetInnerHTML={{ __html: card.exam }} />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Wisch-Stempel */}
      {flipped && (
        <>
          <motion.div
            style={{ opacity: leftOpacity }}
            className="pointer-events-none absolute left-4 top-4 -rotate-12 rounded-2xl border-4 border-hit bg-white/90 px-4 py-1 font-display text-2xl font-extrabold text-hit"
          >
            {leftLabel}
          </motion.div>
          <motion.div
            style={{ opacity: rightOpacity }}
            className="pointer-events-none absolute right-4 top-4 rotate-12 rounded-2xl border-4 border-wiesn bg-white/90 px-4 py-1 font-display text-2xl font-extrabold text-wiesn"
          >
            {rightLabel}
          </motion.div>
        </>
      )}
    </motion.div>
  );
}
