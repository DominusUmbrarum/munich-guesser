"use client";

import type { Flag, FlagGroup } from "@/lib/flags";
import { LANES, SECTION_HINT, SECTION_LABEL, type Section } from "@/lib/priority";
import type { Counts } from "@/lib/queue";
import { FlagChips } from "./Flag";

/**
 * Leiste oben im Lernmodus: zeigt, in welchem Bereich man gerade ist.
 * Reihenfolge: Schwach → Klausurrelevant → Anspruchsvoll → Gefestigt, danach die neuen Karten.
 * Dahinter, durch einen feinen Strich getrennt, die eigenen Markierungen; die der aktuellen Karte ist hervorgehoben.
 * Ohne `current`/`counts` (Extra-Runden) erscheinen nur die Markierungen.
 */
export function SectionBar({ current, counts, flags = [], flag = null }: { current?: Section; counts?: Counts; flags?: FlagGroup[]; flag?: Flag | null }) {
  const items: { key: Section; n: number }[] = counts
    ? [...LANES.map((l) => ({ key: l as Section, n: counts.lanes[l] })), { key: "new" as Section, n: counts.newLeft + counts.learn }]
    : [];
  if (!items.length && !flags.length) return null;
  return (
    <div className="relative mx-auto mt-3 w-full max-w-3xl px-4">
      <div className={`flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] ${items.length ? "" : "justify-center"}`} role="list" aria-label="Bereiche und Markierungen">
        {items.map(({ key, n }) => {
          const active = key === current;
          const off = n === 0 && !active;
          const base = "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs tabular-nums transition";
          const look = active ? "bg-ink font-medium text-void" : "bg-fg/10 text-ink/70";
          return (
            <span key={key} role="listitem" title={SECTION_HINT[key]} aria-current={active ? "step" : undefined} className={`${base} ${look} ${off ? "opacity-40" : ""}`}>
              {SECTION_LABEL[key]}
              <span className={active ? "opacity-80" : "opacity-60"}>{n}</span>
            </span>
          );
        })}
        {items.length > 0 && flags.length > 0 && <span aria-hidden className="mx-1 my-1.5 w-px shrink-0 bg-fg/15" />}
        <FlagChips groups={flags} current={flag} />
      </div>
      {current && <div className="mt-1 text-center text-xs text-ink/55">{SECTION_HINT[current]}</div>}
    </div>
  );
}
