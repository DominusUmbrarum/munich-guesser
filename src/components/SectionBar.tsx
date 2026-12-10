"use client";

import { LANES, SECTION_HINT, SECTION_LABEL, type Section } from "@/lib/priority";
import type { Counts } from "@/lib/queue";

/**
 * Leiste oben im Lernmodus: zeigt, in welchem Bereich man gerade ist.
 * Reihenfolge: Wackelkandidaten → Klausur-Hits → Knackpunkte → Routine, danach die neuen Karten.
 */
export function SectionBar({ current, counts, classic = false }: { current: Section; counts: Counts; classic?: boolean }) {
  const items: { key: Section; n: number }[] = [...LANES.map((l) => ({ key: l as Section, n: counts.lanes[l] })), { key: "new" as Section, n: counts.newLeft + counts.learn }];
  return (
    <div className="relative mx-auto mt-3 w-full max-w-3xl px-4">
      <div className="flex gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none]" role="list" aria-label="Bereiche">
        {items.map(({ key, n }) => {
          const active = key === current;
          const off = n === 0 && !active;
          const base = "flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1 text-xs tabular-nums transition";
          const look = classic
            ? active ? "bg-brezn font-extrabold text-night" : "bg-white/10 font-bold text-white/70"
            : active ? "bg-ink font-medium text-void" : "bg-fg/10 text-ink/70";
          return (
            <span key={key} role="listitem" title={SECTION_HINT[key]} aria-current={active ? "step" : undefined} className={`${base} ${look} ${off ? "opacity-40" : ""}`}>
              {SECTION_LABEL[key]}
              <span className={active ? "opacity-80" : "opacity-60"}>{n}</span>
            </span>
          );
        })}
      </div>
      <div className={`mt-1 text-center text-xs ${classic ? "font-bold text-isar-light" : "text-ink/55"}`}>{SECTION_HINT[current]}</div>
    </div>
  );
}
