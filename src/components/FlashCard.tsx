"use client";
import { animate, motion, useDragControls, useTransform, type MotionValue } from "framer-motion";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { DECK_BY_ID, dayOfCard, deckLabel, deckTones, type Card } from "@/lib/plan";
import { parseDay } from "@/lib/srs";
import type { CardTag } from "@/lib/tags";
import type { Rating } from "@/lib/srs";
import { ExplainableHtml, WhyButton, cardTarget } from "./AiExplain";
import { ExamButton } from "./ExamQuestions";
import { FlagControl, FlagDot, type FlagPick } from "./Flag";
import type { Flag } from "@/lib/flags";

const DAY_SHORT = new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "numeric" });

/** Jede Ecke ist eine Bewertung: links = nicht gewusst, rechts = gewusst; oben = Extrem, unten = knapp. */
export const CORNER: Record<Rating, { name: string; vec: [number, number]; color: string; arrow: string }> = {
  1: { name: "Nochmal", vec: [-1, -1], color: "#F0357F", arrow: "↖" },
  2: { name: "Schwer", vec: [-1, 1], color: "#FF6B2C", arrow: "↙" },
  3: { name: "Gut", vec: [1, 1], color: "#9CC6AA", arrow: "↘" },
  4: { name: "Einfach", vec: [1, -1], color: "#3B5BFF", arrow: "↗" },
};

export const THRESHOLD = 90;

/** Welche Ecke liegt in Zugrichtung? Fast waagrecht: links = Nochmal, rechts = Gut. */
export function cornerAt(dx: number, dy: number, min = THRESHOLD): Rating | null {
  if (Math.hypot(dx, dy) < min) return null;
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
  x,
  y,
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
  exams = 0,
  onExams,
  flag = null,
  onFlag,
}: {
  /** Position der Karte; liegt beim Aufrufer, damit der Hintergrund auf das Ziehen reagieren kann */
  x: MotionValue<number>;
  y: MotionValue<number>;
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
  /** Anzahl passender Prüfungsfragen; > 0 zeigt auf der Rückseite „Prüfungsfragen anzeigen“ */
  exams?: number;
  onExams?: () => void;
  /** Eigene Markierung der Karte: Punkt oben rechts auf Vorder- und Rückseite, Knopf „Markieren“ auf der Rückseite */
  flag?: Flag | null;
  onFlag?: (p: FlagPick) => void;
}) {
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
  // Tag, an dem die Karte im Lernplan zum ersten Mal dran ist (Punkt in der Farbe des Stapels)
  const day = dayOfCard(card.id);
  const dayLabel = day ? DAY_SHORT.format(new Date(parseDay(day.day))) : "";
  // Aura-Stil: Farbfleck des Stapels oben rechts mit Punktraster, leiser Gegenton unten links
  const [tone, counter] = deckTones(card.deck);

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
      initial={{ scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: "spring", stiffness: 300, damping: 30 }}
    >
      <div
        className="flip h-full w-full rounded-squircle transition-shadow duration-300"
        style={{ boxShadow: active ? `0 0 0 2px ${ring}, 0 0 60px ${ring}88` : undefined }}
      >
        <div className={`flip-inner ${flipped ? "is-flipped" : ""}`}>
          {/* Vorderseite */}
          <div className="flip-face tile flex flex-col p-6 sm:p-10">
            <DeckAura tone={tone} counter={counter} />
            <FlagDot flag={flag} className="right-6 top-8 sm:right-10 sm:top-12" />
            <div className="flex flex-wrap items-center gap-2 pr-6">
              {day && (
                <span className="inline-flex items-center gap-2 rounded-full bg-shade/35 py-1 pl-2.5 pr-3 text-sm backdrop-blur" title="Der Tag, an dem diese Karte im Lernplan dran ist">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: tone, boxShadow: `0 0 8px ${tone}` }} />
                  {dayLabel}
                </span>
              )}
              <span className="rounded-full bg-shade/35 px-3 py-1 text-sm text-ink/85 backdrop-blur">{deckLabel(deck)}</span>
              {deck.guest && <span className="rounded-full bg-marker px-3 py-1 text-sm font-medium text-[#0B0B0D]">Gast</span>}
              {tags.map((t) => (
                <span key={t.key} className="inline-flex items-center gap-2 rounded-full bg-shade/35 px-3 py-1 text-sm text-ink/90 backdrop-blur" style={{ boxShadow: `inset 0 0 0 1.5px ${t.color}` }}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color, boxShadow: `0 0 8px ${t.color}` }} />
                  {t.label}
                </span>
              ))}
            </div>
            <div className="mt-3 pl-1 text-sm text-ink/55">{card.topic}</div>
            <div className="flex flex-1 items-center py-6">
              <h2 className="text-3xl font-light leading-[1.15] tracking-tight sm:text-4xl lg:text-5xl" dangerouslySetInnerHTML={{ __html: card.front }} />
            </div>
            <div className="text-sm text-ink/70">
              {disableFlip ? (
                "Tippe unten deine Antwort ein"
              ) : (
                <>
                  <span className="sm:hidden">Tippen zum Umdrehen</span>
                  <span className="hidden sm:inline">Klicken oder Leertaste zum Umdrehen</span>
                </>
              )}
            </div>
          </div>

          {/* Rückseite */}
          <div className="flip-face flip-back tile flex flex-col overflow-hidden" style={{ backgroundColor: "rgb(var(--void2))" }}>
            <DeckAura tone={tone} counter={counter} soft />
            <FlagDot flag={flag} className="right-6 top-7 sm:right-10" />
            <div className="border-b border-fg/10 px-6 pb-4 pr-12 pt-6 sm:px-10 sm:pr-16">
              <div className="text-sm text-ink/50">{card.topic}</div>
              <div className="mt-1 text-lg font-light leading-snug tracking-tight text-ink/80 sm:text-xl" dangerouslySetInnerHTML={{ __html: card.front }} />
            </div>
            <div
              ref={scroller}
              data-scroll
              style={{ touchAction: scrollable ? "pan-y" : "none" }}
              className="answer flex flex-1 flex-col overflow-y-auto overscroll-contain px-6 py-5 text-base sm:px-10 sm:text-lg"
            >
              <ExplainableHtml target={cardTarget(card)} html={card.back} noDrag={false} selectable={false} />
              {card.exam && (
                <div className="mt-5 flex gap-3 rounded-3xl bg-fg/[0.07] p-4 text-sm sm:text-base">
                  <span className="mt-[0.5em] h-2 w-2 shrink-0 rounded-full bg-marker shadow-[0_0_10px_rgb(var(--marker)/0.7)]" />
                  <span>
                    <span className="font-medium">Klausur-Tipp: </span>
                    <span className="text-ink/85" dangerouslySetInnerHTML={{ __html: card.exam }} />
                  </span>
                </div>
              )}
              {/* Knöpfe sitzen unten an der Karte; bei langen Antworten folgen sie direkt dem Text */}
              {flipped && (
                <div className="mt-auto pt-5">
                <WhyButton
                  target={cardTarget(card)}
                  extra={
                    (exams > 0 && onExams) || onFlag ? (
                      <>
                        {exams > 0 && onExams && <ExamButton count={exams} onClick={onExams} />}
                        {onFlag && <FlagControl kind="card" flag={flag} onPick={onFlag} />}
                      </>
                    ) : undefined
                  }
                />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Stempel der Ecke, in die gerade gezogen wird */}
      {flipped && hover && (
        <div
          className="lens pointer-events-none absolute left-1/2 top-5 flex -translate-x-1/2 items-center gap-3 rounded-full py-2 pl-3 pr-6 text-2xl font-light tracking-tight"
          style={{ boxShadow: `inset 0 0 0 1.5px ${CORNER[hover].color}, 0 0 40px ${CORNER[hover].color}66` }}
        >
          <span className="h-3 w-3 rounded-full" style={{ background: CORNER[hover].color }} />
          {CORNER[hover].name}
        </div>
      )}
    </motion.div>
  );
}

/**
 * Aura nach der Vorlage „C · Aura“: weicher Fleck in der Stapelfarbe oben rechts, das Punktraster genau in seiner Mitte,
 * leiser Gegenton unten links. Der Mittelpunkt des Lichts sitzt in festem Abstand zur Ecke, damit es auf schmalen und breiten Karten gleich wirkt.
 */
function DeckAura({ tone, counter, soft = false }: { tone: string; counter: string; soft?: boolean }) {
  const c = "clamp(70px, 11%, 150px)"; // Abstand des Lichtmittelpunkts von oberer und rechter Kante
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]">
      <div className="absolute aspect-square w-[min(80%,440px)] -translate-y-1/2 translate-x-1/2" style={{ right: c, top: c }}>
        <div
          className="absolute inset-0 rounded-full blur-[30px]"
          style={{ background: `radial-gradient(circle, ${tone} 0%, ${tone}d9 34%, ${tone}00 70%)`, opacity: soft ? 0.28 : 0.6 }}
        />
        {!soft && (
          <div
            className="absolute left-1/2 top-1/2 aspect-square w-[48%] -translate-x-1/2 -translate-y-1/2"
            style={{
              backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.55) 1.1px, transparent 1.7px)",
              backgroundSize: "8px 8px",
              backgroundPosition: "center",
              WebkitMaskImage: "radial-gradient(circle, #000 22%, transparent 68%)",
              maskImage: "radial-gradient(circle, #000 22%, transparent 68%)",
            }}
          />
        )}
      </div>
      <div
        className="absolute -bottom-[18%] -left-[16%] aspect-square w-[min(62%,340px)] rounded-full blur-[32px]"
        style={{ background: `radial-gradient(circle, ${counter} 0%, ${counter}00 70%)`, opacity: soft ? 0.12 : 0.26 }}
      />
    </div>
  );
}
