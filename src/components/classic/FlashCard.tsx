"use client";
import { animate, motion, useDragControls, useMotionValue, useTransform } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CardTag } from "@/lib/tags";
import { DECK_BY_ID, deckLabel, type Card } from "@/lib/plan";
import type { Rating } from "@/lib/srs";
import { ExplainableHtml, WhyButton, cardTarget } from "../AiExplain";

/** Jede Ecke ist eine Bewertung: links = nicht gewusst, rechts = gewusst; oben = Extrem, unten = knapp. */
export const CORNER: Record<Rating, { name: string; vec: [number, number]; color: string; arrow: string }> = {
  1: { name: "Nochmal", vec: [-1, -1], color: "#FF4D6D", arrow: "↖" },
  2: { name: "Schwer", vec: [-1, 1], color: "#FFA24D", arrow: "↙" },
  3: { name: "Gut", vec: [1, 1], color: "#2ED8A3", arrow: "↘" },
  4: { name: "Einfach", vec: [1, -1], color: "#1E6BFF", arrow: "↗" },
};

const THRESHOLD = 90;

/** Welche Ecke liegt in Zugrichtung? Fast waagrecht: links = Nochmal, rechts = Gut. */
export function cornerAt(dx: number, dy: number): Rating | null {
  if (Math.hypot(dx, dy) < THRESHOLD) return null;
  const left = dx < 0;
  if (Math.abs(dy) < 28) return left ? 1 : 3;
  const up = dy < 0;
  return left ? (up ? 1 : 2) : up ? 4 : 3;
}

/**
 * Karteikarte. Tippen dreht sie um, danach lässt sie sich frei in eine der vier Ecken ziehen.
 * `suggest`: die KI-Bewertung – die Karte rutscht von selbst ein Stück in die passende Ecke.
 */
export function FlashCard({
  card,
  flipped,
  onFlip,
  onCommit,
  onHover,
  onGrab,
  onDelete,
  fling,
  disableFlip,
  suggest,
  tags = [],
}: {
  card: Card;
  flipped: boolean;
  onFlip: () => void;
  onCommit: (r: Rating) => void;
  onHover: (r: Rating | null) => void;
  onGrab: () => void;
  /** Rechtsklick (Mac/Laptop) oder langes Drücken (Touch): Karte löschen */
  onDelete: () => void;
  /** Von außen (Tasten/Buttons/Auto) ausgelöstes Wegfliegen in eine Ecke */
  fling: { rating: Rating; n: number } | null;
  /** Tipp-Modus: Karte erst nach der Prüfung umdrehen */
  disableFlip?: boolean;
  suggest?: Rating | null;
  /** Klausur-Fokus / Schwache Karte */
  tags?: CardTag[];
}) {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-300, 0, 300], [-12, 0, 12]);
  const controls = useDragControls();
  const [hover, setHover] = useState<Rating | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const [scrollable, setScrollable] = useState(false);
  // Touch (Handy/Tablet, iOS kennt kein Kontextmenü): Karte lange gedrückt halten = löschen
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const pressed = useRef(false);
  const touchLast = useRef(false);
  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };
  useEffect(() => cancelPress, []);
  const deck = DECK_BY_ID.get(card.deck)!;
  const active = hover ?? suggest ?? null;

  // Lange Antworten bleiben scrollbar: nur dann darf der Browser dort Touch-Gesten übernehmen.
  // Neu messen, sobald der Inhalt wächst (z. B. wenn die KI-Erklärung erscheint), sonst ließe sie sich am Handy nicht scrollen.
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const measure = () => setScrollable(el.scrollHeight > el.clientHeight + 2);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    for (const child of Array.from(el.children)) ro.observe(child);
    const mo = new MutationObserver(() => {
      for (const child of Array.from(el.children)) ro.observe(child);
      measure();
    });
    mo.observe(el, { childList: true, subtree: true });
    return () => {
      ro.disconnect();
      mo.disconnect();
    };
  }, [flipped, card.id]);

  const flyOut = (r: Rating) => {
    const w = typeof window !== "undefined" ? window.innerWidth : 800;
    const h = typeof window !== "undefined" ? window.innerHeight : 800;
    const [vx, vy] = CORNER[r].vec;
    animate(y, vy * h * 0.6, { duration: 0.24, ease: "easeIn" });
    animate(x, vx * w, { duration: 0.24, ease: "easeIn" }).then(() => onCommit(r));
  };

  useEffect(() => {
    if (fling) flyOut(fling.rating);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fling?.n]);

  // KI-Vorschlag: Karte wandert von selbst ein Stück in die Ecke
  useEffect(() => {
    if (!suggest || fling) return;
    const [vx, vy] = CORNER[suggest].vec;
    const a = animate(x, vx * 28, { type: "spring", stiffness: 140, damping: 14, delay: 0.15 });
    const b = animate(y, vy * 26, { type: "spring", stiffness: 140, damping: 14, delay: 0.15 });
    return () => {
      a.stop();
      b.stop();
    };
  }, [suggest, fling, x, y]);

  const ring = active ? CORNER[active].color : "transparent";

  return (
    <motion.div
      className="relative h-full w-full select-none"
      style={{ x, y, rotate, touchAction: "none" }}
      drag
      dragControls={controls}
      dragListener={false}
      dragMomentum={false}
      dragElastic={1}
      onPointerDown={(e) => {
        // Nur die markierten Begriffe und der KI-Knopf sind klickbar, überall sonst wird die Karte gezogen/umgedreht
        if (flipped && (e.target as HTMLElement).closest("[data-ai]")) return;
        touchLast.current = e.pointerType !== "mouse";
        pressed.current = false;
        cancelPress();
        if (e.pointerType !== "mouse") {
          press.current = {
            x: e.clientX,
            y: e.clientY,
            timer: setTimeout(() => {
              press.current = null;
              pressed.current = true;
              onDelete();
            }, 700),
          };
        }
        if (!flipped && disableFlip) return;
        // Scrollbare Antwort: dort bleibt Scrollen, gezogen wird an den übrigen Stellen
        // Maus/Trackpad (Mac): Scrollen geht per Rad/Zwei-Finger-Geste, also darf überall gezogen werden
        if (e.pointerType !== "mouse" && scrollable && (e.target as HTMLElement).closest("[data-scroll]")) return;
        if (e.pointerType === "mouse" && e.button !== 0) return;
        if (e.pointerType === "mouse") e.preventDefault(); // kein Text markieren / natives Ziehen beim Mausziehen
        controls.start(e);
      }}
      onPointerMove={(e) => {
        if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 10) cancelPress();
      }}
      onPointerUp={cancelPress}
      onPointerCancel={cancelPress}
      onContextMenu={(e) => {
        e.preventDefault();
        // Touch: das lange Drücken oben übernimmt (sonst käme die Rückfrage doppelt)
        if (!touchLast.current) onDelete();
      }}
      onDragStart={onGrab}
      onDrag={(_, info) => {
        const r = flipped ? cornerAt(info.offset.x, info.offset.y) : null;
        setHover(r);
        onHover(r);
      }}
      onDragEnd={(_, info) => {
        setHover(null);
        onHover(null);
        const dx = info.offset.x + info.velocity.x * 0.12;
        const dy = info.offset.y + info.velocity.y * 0.12;
        if (!flipped) {
          if (!disableFlip && Math.hypot(dx, dy) > THRESHOLD) onFlip();
        } else {
          const r = cornerAt(dx, dy);
          if (r) return flyOut(r);
        }
        animate(x, 0, { type: "spring", stiffness: 400, damping: 28 });
        animate(y, 0, { type: "spring", stiffness: 400, damping: 28 });
      }}
      onTap={() => {
        if (pressed.current) return;
        if (!flipped && !disableFlip) onFlip();
      }}
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 380, damping: 26 }}
    >
      <div
        className="flip h-full w-full rounded-3xl transition-shadow duration-150"
        style={{ boxShadow: active ? `0 0 0 5px ${ring}, 0 0 38px ${ring}` : undefined }}
      >
        <div className={`flip-inner ${flipped ? "is-flipped" : ""}`}>
          {/* Vorderseite */}
          <div className="flip-face cl-card flex flex-col p-6 sm:p-10">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`cl-chip ${deck.guest ? "bg-hit/15 text-hit" : "bg-isar-pale text-isar"}`}>{deckLabel(deck)}</span>
              {tags.map((t) => (
                <span key={t.key} className="cl-chip text-night" style={{ background: `${t.color}33`, boxShadow: `inset 0 0 0 2px ${t.color}` }}>
                  {t.key === "exam" ? "🎯" : "🩹"} {t.label}
                </span>
              ))}
            </div>
            <div className="mt-2 text-xs font-extrabold uppercase tracking-wider text-night/40">{card.topic}</div>
            <div className="flex flex-1 items-center justify-center py-6">
              <h2 className="text-center font-display text-2xl font-extrabold leading-tight sm:text-4xl" dangerouslySetInnerHTML={{ __html: card.front }} />
            </div>
            <div className="text-center text-sm font-bold text-night/40">{disableFlip ? "Tippe unten deine Antwort ein" : "Tippen zum Umdrehen · Leertaste"}</div>
          </div>

          {/* Rückseite */}
          <div className="flip-face flip-back cl-card flex flex-col overflow-hidden">
            <div className="border-b-2 border-isar-pale px-6 pb-3 pt-5 sm:px-10">
              <div className="text-xs font-extrabold uppercase tracking-wider text-night/40">{card.topic}</div>
              <div className="font-display text-lg font-extrabold leading-snug text-night/70 sm:text-xl" dangerouslySetInnerHTML={{ __html: card.front }} />
            </div>
            <div
              ref={scroller}
              data-scroll
              style={{ touchAction: scrollable ? "pan-y" : "none" }}
              className="answer flex-1 overflow-y-auto overscroll-contain px-6 py-4 text-base font-semibold sm:px-10 sm:text-lg"
            >
              <ExplainableHtml target={cardTarget(card)} html={card.back} noDrag={false} selectable={false} skin="classic" />
              {card.exam && (
                <div className="mt-4 rounded-2xl bg-brezn/25 p-3 text-sm font-bold text-night sm:text-base">
                  <span className="mr-1">🎯</span>
                  <span className="font-extrabold">Klausur-Tipp: </span>
                  <span dangerouslySetInnerHTML={{ __html: card.exam }} />
                </div>
              )}
              {flipped && <WhyButton target={cardTarget(card)} skin="classic" />}
            </div>
          </div>
        </div>
      </div>

      {/* Stempel der Ecke, in die gerade gezogen wird */}
      {flipped && hover && (
        <div
          className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-2xl border-4 bg-white/95 px-5 py-1 font-display text-3xl font-extrabold"
          style={{ borderColor: CORNER[hover].color, color: CORNER[hover].color }}
        >
          {CORNER[hover].name}
        </div>
      )}
    </motion.div>
  );
}
