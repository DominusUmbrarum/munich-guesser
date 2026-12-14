"use client";
// KI-Erklärungen auf der Karte: „Warum ist das richtig?“, klickbare Glossar-Begriffe und eigene Markierungen.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import glossary from "@/lib/ai/glossary.json";
import { SOURCE_LABEL, explain, type Explained } from "@/lib/ai/client";
import { highlightTerms, termRegex } from "@/lib/ai/highlight";
import { WEEKS, type ExplainKind, type Target, type Week } from "@/lib/ai/prompts";
import { DECK_BY_ID, type Card } from "@/lib/plan";
import type { Question } from "@/lib/questions";

type Skin = "aura" | "classic";

const GLOSSARY_RE = termRegex(Object.values(glossary as Record<string, string[]>).flat());
const weekOf = (q: Question): Week => (WEEKS.includes(q.topic as Week) ? (q.topic as Week) : "g");
/** Erklär-Ziel einer Prüfungsfrage bzw. einer Karteikarte. */
export const questionTarget = (q: Question): Target => ({ qid: q.id, week: weekOf(q) });
export function cardTarget(c: Card): Target {
  const d = DECK_BY_ID.get(c.deck);
  return { cid: c.id, week: d && !d.guest ? (`w${d.week}` as Week) : "g" };
}
const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const MAX_SELECTION = 60;

/** Framer-Drag (Wischen zur nächsten Karte) soll Markieren von Text nicht verhindern. */
function useNoDrag<T extends HTMLElement>(enabled: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    const stop = (e: PointerEvent) => e.stopPropagation();
    el.addEventListener("pointerdown", stop);
    return () => el.removeEventListener("pointerdown", stop);
  }, [enabled]);
  return ref;
}

type Anchor = { left: number; top: number; bottom: number };
const anchorOf = (r: DOMRect): Anchor => ({ left: r.left + r.width / 2, top: r.top, bottom: r.bottom });

function SourceBadge({ source, skin }: { source: Explained["source"]; skin: Skin }) {
  const cached = source !== "new";
  const cls =
    skin === "classic"
      ? cached
        ? "bg-wiesn/20 text-emerald-700"
        : "bg-isar/15 text-isar"
      : cached
        ? "bg-sage/20 text-sage-ink"
        : "bg-fg/[0.08] text-ink/60";
  return <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${cls}`}>{SOURCE_LABEL[source]}</span>;
}

/** Kleines Popover mit der Kurzerklärung eines Begriffs. */
function TermPopover({ target, term, anchor, skin, onClose }: { target: Target; term: string; anchor: Anchor; skin: Skin; onClose: () => void }) {
  const [res, setRes] = useState<Explained | null>(null);
  const [error, setError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  useEffect(() => {
    let live = true;
    setRes(null);
    setError(null);
    explain("term", { ...target, term })
      .then((r) => live && setRes(r))
      .catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
  }, [target.qid, target.cid, target.week, term]); // eslint-disable-line react-hooks/exhaustive-deps

  // unter dem Begriff, bei Platzmangel darüber; seitlich im Fenster halten
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    const left = Math.min(Math.max(8, anchor.left - w / 2), window.innerWidth - w - 8);
    const below = anchor.bottom + 8;
    const top = below + h > window.innerHeight - 8 ? Math.max(8, anchor.top - h - 8) : below;
    setPos({ left, top });
  }, [anchor, res, error]);

  useEffect(() => {
    const outside = (e: PointerEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation(); // Escape schließt nur das Popover, nicht die ganze Lernrunde
      onClose();
    };
    const scroll = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", key, true);
    window.addEventListener("scroll", scroll, true);
    window.addEventListener("resize", onClose);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("keydown", key, true);
      window.removeEventListener("scroll", scroll, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  const shell =
    skin === "classic"
      ? "rounded-2xl bg-white text-night shadow-2xl ring-1 ring-night/10"
      : "rounded-3xl bg-void-2/95 text-ink shadow-[0_20px_60px_rgba(0,0,0,0.45)] ring-1 ring-fg/15 backdrop-blur-xl";
  return createPortal(
    <div
      ref={box}
      data-ai
      role="dialog"
      aria-label={`Erklärung: ${term}`}
      className={`fixed z-[100] w-[min(22rem,calc(100vw-16px))] p-4 ${shell}`}
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className={`text-sm font-semibold ${skin === "classic" ? "font-display" : ""}`}>{term}</div>
        <button onClick={onClose} aria-label="Schließen" className="-mr-1 -mt-1 rounded-full px-2 text-lg leading-none opacity-50 hover:opacity-100">
          ×
        </button>
      </div>
      <div className="mt-1.5 text-sm leading-relaxed">
        {error ? <span className="text-rose">{error}</span> : res ? res.text : <span className="animate-pulse opacity-60">Erklärung wird geladen …</span>}
      </div>
      {res && (
        <div className="mt-2.5">
          <SourceBadge source={res.source} skin={skin} />
        </div>
      )}
    </div>,
    document.body,
  );
}

/**
 * HTML einer Karte (Frage oder Erklärung) mit klickbaren Glossar-Begriffen. Eigene Markierungen
 * (höchstens 6 Wörter) lassen sich über den eingeblendeten Knopf „Erklären“ ebenfalls erklären.
 */
export function ExplainableHtml({
  target,
  html,
  skin = "aura",
  className,
  highlight = true,
  noDrag = true,
  selectable = true,
  as: Tag = "div",
}: {
  target: Target;
  html: string;
  skin?: Skin;
  className?: string;
  highlight?: boolean;
  /** Wischen der umgebenden Karte hier abschalten, damit man Text markieren kann (Prüfungsfragen) */
  noDrag?: boolean;
  /** Eigene Markierungen erlauben (aus bei Karteikarten: dort wird die Karte gezogen, nur markierte Begriffe sind klickbar) */
  selectable?: boolean;
  as?: "div" | "h2";
}) {
  const ref = useNoDrag<HTMLDivElement>(noDrag);
  const [open, setOpen] = useState<{ term: string; anchor: Anchor } | null>(null);
  const [sel, setSel] = useState<{ term: string; anchor: Anchor } | null>(null);
  const marked = useMemo(() => (highlight ? highlightTerms(html, GLOSSARY_RE) : html), [html, highlight]);
  const close = useCallback(() => setOpen(null), []);

  const onClick = (e: React.MouseEvent) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>(".gl-term");
    if (!t?.dataset.term) return;
    e.stopPropagation();
    setSel(null);
    setOpen({ term: t.dataset.term, anchor: anchorOf(t.getBoundingClientRect()) });
  };

  // eigene Markierung erkennen
  useEffect(() => {
    if (!selectable) return;
    const check = () => {
      const s = window.getSelection();
      const el = ref.current;
      if (!s || s.isCollapsed || !el || !s.rangeCount || !el.contains(s.anchorNode) || !el.contains(s.focusNode)) return setSel(null);
      const term = s.toString().replace(/\s+/g, " ").trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      if (!term || term.length > MAX_SELECTION || term.split(" ").length > 6) return setSel(null);
      setSel({ term, anchor: anchorOf(s.getRangeAt(0).getBoundingClientRect()) });
    };
    document.addEventListener("selectionchange", check);
    return () => document.removeEventListener("selectionchange", check);
  }, [ref, selectable]);

  const chip = skin === "classic" ? "bg-brezn text-night font-display font-extrabold" : "bg-ink text-void font-medium";
  return (
    <>
      <Tag ref={ref as React.Ref<HTMLDivElement & HTMLHeadingElement>} className={`${selectable ? "select-text " : ""}${className ?? ""}`} style={selectable ? { WebkitUserSelect: "text", userSelect: "text" } : undefined} onClick={onClick} dangerouslySetInnerHTML={{ __html: marked }} />
      {sel &&
        !open &&
        createPortal(
          <button
            data-ai
            onPointerDown={(e) => e.preventDefault()} // Markierung beim Tippen nicht verlieren
            onClick={() => {
              setOpen(sel);
              setSel(null);
              window.getSelection()?.removeAllRanges();
            }}
            className={`fixed z-[100] -translate-x-1/2 rounded-full px-3.5 py-1.5 text-sm shadow-lg ${chip}`}
            style={{ left: sel.anchor.left, top: sel.anchor.bottom + 8 }}
          >
            „{sel.term.length > 28 ? sel.term.slice(0, 27) + "…" : sel.term}“ erklären
          </button>,
          document.body,
        )}
      {open && <TermPopover target={target} term={open.term} anchor={open.anchor} skin={skin} onClose={close} />}
    </>
  );
}

/**
 * KI-Knopf mit Antwortfeld. Prüfungsfrage: „Warum ist das richtig?“ (mit der gewählten Antwort).
 * Karteikarte: „Erklär mir das“ (warum die Antwort auf der Rückseite so ist).
 */
/** Holt eine Erklärung erst auf Klick (vorher Cache: Gerät → Server → KI). */
function useExplain(kind: ExplainKind, target: Target, pick?: number) {
  const [res, setRes] = useState<Explained | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setRes(null);
    setError(null);
    setBusy(false);
  }, [target.qid, target.cid, pick]);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      setRes(await explain(kind, { ...target, pick }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return { res, error, busy, run };
}

function AiButton({ title, busy, onClick, skin, small }: { title: string; busy: boolean; onClick: () => void; skin: Skin; small?: boolean }) {
  const size = small ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm";
  const cls =
    skin === "classic"
      ? `rounded-full bg-isar ${size} font-display font-extrabold text-white disabled:opacity-60`
      : `rounded-full bg-fg/[0.08] ${size} font-medium text-ink shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.14)] hover:bg-fg/[0.13] disabled:opacity-60`;
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      disabled={busy}
      className={cls}
    >
      {busy ? "KI denkt nach …" : title}
    </button>
  );
}

function AnswerBox({ title, res, target, skin, children }: { title: string; res: Explained; target: Target; skin: Skin; children?: React.ReactNode }) {
  // Erklärung ins Bild holen (auf der Karte scrollt nur die Rückseite, nicht die Seite)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    const sc = el?.closest<HTMLElement>("[data-scroll]");
    if (!el) return;
    requestAnimationFrame(() => {
      if (sc) {
        const top = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 12;
        sc.scrollTo({ top: Math.min(top, sc.scrollHeight - sc.clientHeight), behavior: "smooth" });
      } else el.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }, []);
  return (
    <div ref={box} data-ai className={`mt-3 rounded-2xl p-3.5 ${skin === "classic" ? "bg-isar-pale/60 text-night" : "bg-fg/[0.05] shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.08)]"}`}>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className={`text-xs font-semibold uppercase tracking-wide ${skin === "classic" ? "text-isar" : "text-ink/55"}`}>{title}</span>
        <SourceBadge source={res.source} skin={skin} />
      </div>
      {/* Karteikarte: kein eigenes Markieren (würde am Handy/Safari das Ziehen stören), nur die markierten Begriffe */}
      <ExplainableHtml target={target} html={escapeHtml(res.text)} skin={skin} className="answer text-sm leading-relaxed" selectable={!target.cid} />
      {children}
    </div>
  );
}

/** „Genauer erklären“: größeres Modell, längere Antwort, eigener Cache. Nur auf bewussten Klick. */
function DetailButton({ target, skin }: { target: Target; skin: Skin }) {
  const { res, error, busy, run } = useExplain("detail", target);
  if (res) return <AnswerBox title="🔍 Genauer erklärt" res={res} target={target} skin={skin} />;
  return (
    <div className="mt-2.5" data-ai>
      <AiButton title="🔍 Genauer erklären" busy={busy} onClick={run} skin={skin} small />
      {error && <div className="mt-2 text-sm text-rose">{error}</div>}
    </div>
  );
}

/** `extra`: weitere Knöpfe in derselben Reihe (z. B. „Prüfungsfragen anzeigen“), bleiben auch nach der Erklärung sichtbar. */
export function WhyButton({ target, pick, skin = "aura", label, extra }: { target: Target; pick?: number; skin?: Skin; label?: string; extra?: React.ReactNode }) {
  const kind = target.cid ? "card" : "why";
  const title = label ?? (kind === "card" ? "Erklär mir das" : "Warum ist das richtig?");
  const { res, error, busy, run } = useExplain(kind, target, pick);
  if (!res)
    return (
      <div className="mt-3" data-ai>
        <div className="flex flex-wrap items-center gap-2">
          <AiButton title={`✨ ${title}`} busy={busy} onClick={run} skin={skin} />
          {extra}
        </div>
        {error && <div className="mt-2 text-sm text-rose">{error}</div>}
      </div>
    );
  return (
    <>
      <AnswerBox title={`✨ ${title}`} res={res} target={target} skin={skin}>
        <DetailButton target={target} skin={skin} />
      </AnswerBox>
      {extra && (
        <div className="mt-3" data-ai>
          {extra}
        </div>
      )}
    </>
  );
}
