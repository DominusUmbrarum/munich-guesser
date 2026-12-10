"use client";
import type { DotRow, DotStatus } from "@/lib/charts";
import { PRIORITY_LABEL } from "@/lib/topics";
import type { Skin } from "./skin";

const LEGEND_CARDS: { s: DotStatus; label: string }[] = [
  { s: "again", label: "Nochmal" },
  { s: "hard", label: "Schwer" },
  { s: "good", label: "Gut" },
  { s: "easy", label: "Einfach" },
  { s: "fresh", label: "neu" },
];
const LEGEND_QUESTIONS: { s: DotStatus; label: string }[] = [
  { s: "right", label: "richtig" },
  { s: "wrong", label: "falsch" },
  { s: "open", label: "offen" },
];

/**
 * Punkt-Diagramm: eine Zeile je Set oder Thema, jede Karte bzw. Frage ein Punkt.
 * Punkte mit Ring sind klausur-relevant. Rechts steht, wie oft das Thema in früheren Klausuren dran war.
 */
export function DotPlot({
  rows,
  skin,
  kind,
  weightLabel,
  groupNotes = {},
  onRow,
}: {
  rows: DotRow[];
  skin: Skin;
  kind: "cards" | "questions";
  weightLabel: string;
  groupNotes?: Record<string, string>;
  onRow?: (r: DotRow) => void;
}) {
  const hasSeen = rows.some((r) => r.dots.some((d) => d.status === "seen"));
  const legend = kind === "cards" ? (hasSeen ? [...LEGEND_CARDS, { s: "seen" as DotStatus, label: "geübt, Bewertung unbekannt" }] : LEGEND_CARDS) : LEGEND_QUESTIONS;
  const examLegend = kind === "cards" ? "so ähnlich schon in Klausuren gefragt" : "echte Klausurfrage (gelb umrandet)";
  let lastGroup: string | undefined;
  // Balkenlänge: längste Zeile = volle Breite, Klausur- und Übungsfragen hintereinander
  const scale = Math.max(1, ...rows.map((r) => (r.weight?.exam ?? 0) + (r.weight?.practice ?? 0)));
  return (
    <div>
      <ul className={`mb-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs ${skin.muted}`}>
        {legend.map((l) => (
          <li key={l.s} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${skin.dot[l.s]}`} />
            {l.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${skin.dot[legend[0].s]} ${skin.examRing}`} /> {examLegend}
        </li>
      </ul>
      <ol className="space-y-1.5">
        {rows.map((r) => {
          const header = r.group && r.group !== lastGroup ? r.group : null;
          lastGroup = r.group;
          const pct = r.dots.length ? Math.round((r.done / r.dots.length) * 100) : 0;
          const w = r.weight;
          return (
            <li key={r.key}>
              {header && (
                <div className={`mb-1 mt-3 flex flex-wrap items-baseline gap-x-3 text-xs uppercase tracking-wide first:mt-0 ${skin.faint}`}>
                  <span>{header}</span>
                  {groupNotes[header] && <span className="normal-case tracking-normal">{groupNotes[header]}</span>}
                </div>
              )}
              <div className="grid items-start gap-x-4 gap-y-1.5 rounded-xl px-2 py-2 sm:grid-cols-[11rem_1fr_9rem] lg:grid-cols-[13rem_1fr_11rem]">
                <button type="button" disabled={!onRow || !r.ids.length} onClick={() => onRow?.(r)} className="min-w-0 text-left enabled:hover:opacity-80" title={onRow && r.ids.length ? "Extra-Runde mit diesen Karten starten" : r.sub}>
                  <span className={`flex flex-wrap items-center gap-x-2 gap-y-1 leading-tight ${skin.title}`}>
                    <span className="min-w-0 break-words">{r.label}</span>
                    {w?.priority && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium leading-none ${skin.priority[w.priority]}`}>{PRIORITY_LABEL[w.priority]}</span>}
                  </span>
                  <span className={`block text-xs ${skin.muted}`}>
                    {r.done}/{r.dots.length} {kind === "cards" ? "sicher" : "richtig"} · {pct} %{r.sub && w?.priority ? ` · ${r.sub}` : ""}
                  </span>
                </button>
                <div className="flex flex-wrap gap-1 pt-1" role="img" aria-label={`${r.label}: ${r.done} von ${r.dots.length}`}>
                  {r.dots.map((d) => (
                    <span key={d.key} title={d.label} className={`h-2.5 w-2.5 rounded-full ${skin.dot[d.status]} ${d.exam ? `${skin.examRing} m-[2px]` : ""}`} />
                  ))}
                </div>
                {w ? (
                  <div className="min-w-0 sm:pt-0.5" title={`${w.exam} Fragen aus echten Klausuren, ${w.practice} aus Übungssets`}>
                    <div className={`flex h-2 overflow-hidden rounded-full ${skin.track}`}>
                      <div className={skin.weight.exam} style={{ width: `${(w.exam / scale) * 100}%` }} />
                      <div className={skin.weight.practice} style={{ width: `${(w.practice / scale) * 100}%` }} />
                    </div>
                    <div className={`mt-1 text-[11px] tabular-nums ${skin.muted}`}>
                      {w.exam} Klausur · {w.practice} Übung
                    </div>
                  </div>
                ) : (
                  <div />
                )}
              </div>
            </li>
          );
        })}
      </ol>
      <p className={`mt-3 text-xs ${skin.muted}`}>
        {weightLabel}
        <span className="ml-3 inline-flex items-center gap-1.5">
          <span className={`inline-block h-1.5 w-4 rounded-full ${skin.weight.exam}`} /> Klausurfragen
          <span className={`ml-2 inline-block h-1.5 w-4 rounded-full ${skin.weight.practice}`} /> Übungsfragen
        </span>
      </p>
    </div>
  );
}
