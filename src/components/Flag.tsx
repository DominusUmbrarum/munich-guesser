"use client";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useId, useState } from "react";
import { FLAG_CAT, FLAG_CATS, FLAG_COLORS, FLAG_HEX, type Flag, type FlagCat, type FlagColor, type FlagGroup } from "@/lib/flags";
import { play } from "@/lib/sound";
import { Icon } from "./ui";

export type FlagPick = { cat?: FlagCat; color?: FlagColor } | null;

/**
 * Markieren-Knopf mit aufklappender Auswahl (Grund + Farbe) direkt darunter.
 * Klappt im Fluss auf statt als schwebendes Menü: so bleibt es auch in scrollbaren Karten und am Handy vollständig sichtbar.
 * Tastendrücke bleiben hier drin, damit Leertaste/Enter nicht gleichzeitig die Karte bewerten.
 */
export function FlagControl({ flag, onPick, kind }: { flag: Flag | null; onPick: (p: FlagPick) => void; kind: "card" | "question" }) {
  const [open, setOpen] = useState(false);
  const calm = useReducedMotion();
  const panelId = useId();
  const hex = flag ? FLAG_HEX[flag.color] : null;
  const choose = (p: FlagPick) => {
    play("tick", { rate: p ? 1.4 : 0.9, volume: 0.5 });
    onPick(p);
  };

  return (
    <>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => e.stopPropagation()}
        className="inline-flex h-10 items-center gap-2 rounded-full bg-fg/[0.08] pl-3 pr-4 text-sm font-medium text-ink shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.14)] transition-colors hover:bg-fg/[0.13]"
        style={hex ? { boxShadow: `inset 0 0 0 1.5px ${hex}99` } : undefined}
      >
        {flag && hex ? <Dot hex={hex} size={10} /> : <Icon name="flag" size={16} className="text-ink/80" />}
        {flag ? FLAG_CAT[flag.cat].label : "Markieren"}
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="panel"
            role="group"
            aria-label={kind === "card" ? "Karte markieren" : "Frage markieren"}
            initial={calm ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={calm ? { opacity: 1 } : { opacity: 1, height: "auto" }}
            exit={calm ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ type: "spring", stiffness: 420, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape") setOpen(false);
            }}
            className="basis-full overflow-hidden"
          >
            <div className="rounded-3xl bg-fg/[0.05] p-4 shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.08)] sm:p-5">
              <div className="text-xs text-ink/55">Warum markierst du {kind === "card" ? "die Karte" : "die Frage"}?</div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {FLAG_CATS.map((c) => {
                  const on = flag?.cat === c.key;
                  const dot = on && hex ? hex : FLAG_HEX[c.color];
                  return (
                    <button
                      key={c.key}
                      type="button"
                      aria-pressed={on}
                      title={c.hint}
                      onClick={() => choose({ cat: c.key })}
                      className={`inline-flex items-center gap-2 rounded-full py-1.5 pl-2.5 pr-3.5 text-sm transition-colors ${
                        on ? "bg-ink font-medium text-void" : "bg-fg/[0.07] text-ink/85 hover:bg-fg/[0.13]"
                      }`}
                    >
                      <Dot hex={dot} size={8} glow={!on} />
                      {c.label}
                    </button>
                  );
                })}
              </div>
              {flag && <p className="mt-2 text-xs text-ink/55">{FLAG_CAT[flag.cat].hint}</p>}

              <div className="mt-4 text-xs text-ink/55">Farbe</div>
              <div className="mt-2 flex flex-wrap items-center gap-2.5">
                {FLAG_COLORS.map((c) => {
                  const on = flag?.color === c.key;
                  return (
                    <button
                      key={c.key}
                      type="button"
                      aria-pressed={on}
                      aria-label={c.name}
                      title={c.name}
                      onClick={() => choose({ color: c.key })}
                      className="grid h-8 w-8 place-items-center rounded-full transition-transform hover:scale-110 active:scale-95"
                      style={{ boxShadow: on ? `0 0 0 2px rgb(var(--void2)), 0 0 0 3.5px ${c.hex}` : undefined }}
                    >
                      <span className="h-5 w-5 rounded-full" style={{ background: c.hex, boxShadow: `0 0 10px ${c.hex}66` }} />
                    </button>
                  );
                })}
                <div className="ml-auto flex gap-1">
                  {flag && (
                    <button type="button" onClick={() => choose(null)} className="rounded-full px-3 py-1.5 text-sm text-ink/70 hover:bg-fg/[0.08] hover:text-ink">
                      Markierung entfernen
                    </button>
                  )}
                  <button type="button" onClick={() => setOpen(false)} className="rounded-full px-3 py-1.5 text-sm font-medium text-ink hover:bg-fg/[0.08]">
                    Fertig
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function Dot({ hex, size, glow = true }: { hex: string; size: number; glow?: boolean }) {
  return <span className="shrink-0 rounded-full" style={{ width: size, height: size, background: hex, boxShadow: glow ? `0 0 8px ${hex}` : undefined }} />;
}

/**
 * Kleiner Punkt in der Farbe der Markierung, oben rechts auf Karte oder Frage.
 * Taucht beim Setzen mit einem kurzen Aufleuchten auf, damit man sieht, dass es geklappt hat.
 */
export function FlagDot({ flag, className = "" }: { flag: Flag | null; className?: string }) {
  const calm = useReducedMotion();
  return (
    <AnimatePresence>
      {flag && (
        <motion.span
          key={flag.color}
          role="img"
          aria-label={`Markiert: ${FLAG_CAT[flag.cat].label}`}
          title={`Markiert: ${FLAG_CAT[flag.cat].label}`}
          initial={calm ? { opacity: 0 } : { scale: 0, opacity: 0 }}
          animate={calm ? { opacity: 1 } : { scale: [0, 1.6, 1], opacity: 1 }}
          exit={{ scale: 0, opacity: 0 }}
          transition={{ duration: 0.4, ease: "easeOut" }}
          className={`pointer-events-auto absolute z-10 block h-3 w-3 rounded-full ${className}`}
          style={{ background: FLAG_HEX[flag.color], boxShadow: `0 0 0 2.5px rgb(var(--shade) / 0.55), 0 0 0 5px ${FLAG_HEX[flag.color]}40, 0 0 14px ${FLAG_HEX[flag.color]}` }}
        />
      )}
    </AnimatePresence>
  );
}

/** Markierungen als Chips (Punkt + Grund + Anzahl), z. B. in der Leiste oben. `current`: Markierung des gerade gezeigten Eintrags. */
export function FlagChips({ groups, current }: { groups: FlagGroup[]; current?: Flag | null }) {
  return (
    <>
      {groups.map((g) => {
        const hex = FLAG_HEX[g.color];
        const active = !!current && current.cat === g.cat && current.color === g.color;
        return (
          <span
            key={`${g.cat}|${g.color}`}
            role="listitem"
            title={`${FLAG_CAT[g.cat].hint}${active ? " · diese Karte" : ""}`}
            aria-current={active ? "true" : undefined}
            className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs tabular-nums transition ${active ? "bg-fg/[0.14] font-medium text-ink" : "bg-fg/10 text-ink/70"}`}
            style={active ? { boxShadow: `inset 0 0 0 1.5px ${hex}` } : undefined}
          >
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: hex, boxShadow: `0 0 6px ${hex}` }} />
            {FLAG_CAT[g.cat].label}
            <span className={active ? "opacity-80" : "opacity-60"}>{g.ids.length}</span>
          </span>
        );
      })}
    </>
  );
}
