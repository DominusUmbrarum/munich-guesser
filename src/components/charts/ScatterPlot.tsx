"use client";
import type { DotRow, DotStatus } from "@/lib/charts";
import { PRIORITY_LABEL } from "@/lib/topics";
import type { Skin } from "./skin";

const PLOT_H = 200; // Höhe des Streudiagramms
const BAND_H = 46; // Streifen „noch nicht geübt“
const STRIP_H = 64; // Balken „wie oft in Klausuren“
const LABEL_H = 128; // Spaltenbeschriftung (senkrecht)
const DOT = 8;

const LEGEND_CARDS: { s: DotStatus; label: string }[] = [
  { s: "again", label: "Nochmal" },
  { s: "hard", label: "Schwer" },
  { s: "good", label: "Gut" },
  { s: "easy", label: "Einfach" },
  { s: "fresh", label: "neu" },
];
const LEGEND_QUESTIONS: { s: DotStatus; label: string }[] = [
  { s: "right", label: "zuletzt richtig" },
  { s: "wrong", label: "zuletzt falsch" },
  { s: "open", label: "offen" },
];

/** Stabiler Pseudo-Zufall 0…1 aus einem Text, damit die Punkte bei jedem Zeichnen am selben Platz bleiben. */
function hash(s: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10007) / 10007;
}

const colWidth = (n: number) => Math.round(Math.max(30, Math.min(78, 12 + Math.sqrt(n) * 8)));

/**
 * Streudiagramm: eine Spalte je Set oder Thema, jede Karte bzw. Frage ein Punkt.
 * Höhe = wie sicher (Karten) bzw. Trefferquote (Fragen). Wer noch nie geübt wurde, liegt im Streifen unten.
 * Oben zeigen Balken, wie oft das Thema in früheren Klausuren dran war. Punkte mit Ring sind klausur-relevant.
 */
export function ScatterPlot({
  columns,
  skin,
  kind,
  yLabel,
  groupNotes = {},
  note,
  onColumn,
}: {
  columns: DotRow[];
  skin: Skin;
  kind: "cards" | "questions";
  yLabel: string;
  groupNotes?: Record<string, string>;
  note: string;
  onColumn?: (r: DotRow) => void;
}) {
  const hasSeen = columns.some((r) => r.dots.some((d) => d.status === "seen"));
  const legend = kind === "cards" ? (hasSeen ? [...LEGEND_CARDS, { s: "seen" as DotStatus, label: "geübt, Bewertung unbekannt" }] : LEGEND_CARDS) : LEGEND_QUESTIONS;
  const scale = Math.max(1, ...columns.map((r) => (r.weight?.exam ?? 0) + (r.weight?.practice ?? 0)));
  const hasWeight = columns.some((r) => r.weight);
  const widths = columns.map((r) => colWidth(r.dots.length));
  const total = widths.reduce((a, b) => a + b, 0);

  return (
    <div>
      <ul className={`mb-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs ${skin.muted}`}>
        {legend.map((l) => (
          <li key={l.s} className="flex items-center gap-1.5">
            <span className={`h-2.5 w-2.5 rounded-full ${skin.dot[l.s]}`} />
            {l.label}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className={`h-2.5 w-2.5 rounded-full ${skin.dot[legend[0].s]} ${skin.examRing}`} /> {kind === "cards" ? "so ähnlich schon in Klausuren gefragt" : "echte Klausurfrage"}
        </li>
      </ul>

      <div className="flex">
        {/* feste Achse links */}
        <div className="relative w-12 shrink-0 text-right text-[10px] tabular-nums" aria-hidden>
          {hasWeight && (
            <div className={`absolute right-1 top-0 flex items-end leading-tight ${skin.faint}`} style={{ height: STRIP_H }}>
              Klausur-
              <br />
              fragen
            </div>
          )}
          <div className="relative" style={{ marginTop: hasWeight ? STRIP_H + 8 : 0, height: PLOT_H }}>
            {[1, 0.5, 0].map((t) => (
              <span key={t} className={`absolute right-1 -translate-y-1/2 ${skin.faint}`} style={{ top: (1 - t) * PLOT_H }}>
                {Math.round(t * 100)} %
              </span>
            ))}
            <span className={`absolute -left-1 top-1/2 origin-center -translate-y-1/2 -rotate-90 whitespace-nowrap text-[10px] ${skin.faint}`} style={{ left: -22 }}>
              {yLabel}
            </span>
          </div>
          <div className={`flex items-center justify-end pr-1 text-[10px] leading-tight ${skin.faint}`} style={{ height: BAND_H }}>
            ungeübt
          </div>
        </div>

        {/* Spalten: wischbar, wenn der Platz nicht reicht */}
        <div className="min-w-0 flex-1 overflow-x-auto pb-1">
          <div className="flex" style={{ minWidth: total }}>
            {columns.map((r, i) => {
              const w = r.weight;
              const startGroup = r.group && r.group !== columns[i - 1]?.group;
              return (
                <div key={r.key} className={`relative flex flex-col ${startGroup && i > 0 ? "ml-2 border-l border-fg/15 pl-1" : ""}`} style={{ flex: `${widths[i]} 0 ${widths[i]}px` }}>
                  {hasWeight && (
                    <div className="relative flex items-end justify-center px-0.5" style={{ height: STRIP_H }} title={w ? `${w.exam} Fragen aus echten Klausuren, ${w.practice} aus Übungssets` : "keine Auswertung für dieses Set"}>
                      {w && (
                        <div className="flex w-full max-w-7 flex-col items-center">
                          <span className={`mb-0.5 text-[10px] tabular-nums ${skin.muted}`}>{w.exam}</span>
                          <div className="flex w-full flex-col overflow-hidden rounded-t-md" style={{ height: Math.max(2, ((w.exam + w.practice) / scale) * (STRIP_H - 16)) }}>
                            <div className={skin.weight.practice} style={{ flex: w.practice }} />
                            <div className={skin.weight.exam} style={{ flex: w.exam }} />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                  {hasWeight && <div className={`mx-0.5 mt-px h-[3px] rounded-full ${w?.priority ? skin.prioDot[w.priority] : "bg-transparent"}`} title={w?.priority ? `Priorität: ${PRIORITY_LABEL[w.priority]}` : undefined} />}
                  {startGroup && (
                    <span className={`pointer-events-none absolute left-1 top-0 whitespace-nowrap text-[9px] uppercase tracking-wide ${skin.faint}`} style={{ marginTop: -2 }}>
                      {r.group}
                    </span>
                  )}

                  <div className="relative mt-2" style={{ height: PLOT_H }}>
                    <div className={`absolute inset-0 ${i % 2 ? "" : skin.band}`} />
                    <div className={`absolute inset-x-0 top-1/2 h-px ${skin.track}`} />
                    {r.dots.map((d) =>
                      d.y === null ? null : (
                        <span
                          key={d.key}
                          title={`${d.label}${d.exam ? " (Klausur)" : ""}`}
                          className={`absolute rounded-full ${skin.dot[d.status]} ${d.exam ? skin.examRing : ""}`}
                          style={{
                            width: DOT,
                            height: DOT,
                            left: `calc(${8 + hash(d.key, 1) * 84}% - ${DOT / 2}px)`,
                            bottom: `calc(${4 + (d.y + (hash(d.key, 2) - 0.5) * 0.08) * 92}% - ${DOT / 2}px)`,
                          }}
                        />
                      ),
                    )}
                  </div>

                  <div className={`relative mt-1 rounded-b-lg ${skin.band}`} style={{ height: BAND_H }}>
                    {r.dots.map((d) =>
                      d.y !== null ? null : (
                        <span
                          key={d.key}
                          title={`${d.label}${d.exam ? " (Klausur)" : ""}`}
                          className={`absolute rounded-full ${skin.dot[d.status]} ${d.exam ? skin.examRing : ""}`}
                          style={{
                            width: DOT,
                            height: DOT,
                            left: `calc(${8 + hash(d.key, 3) * 84}% - ${DOT / 2}px)`,
                            bottom: `calc(${8 + hash(d.key, 4) * 76}% - ${DOT / 2}px)`,
                          }}
                        />
                      ),
                    )}
                  </div>
                  <div className={`mt-0.5 text-center text-[10px] tabular-nums ${r.dots.some((d) => d.y === null) ? skin.muted : skin.faint}`} title="Karten bzw. Fragen, die noch nicht geübt wurden">
                    {r.dots.filter((d) => d.y === null).length}
                  </div>

                  <button
                    type="button"
                    disabled={!onColumn || !r.ids.length}
                    onClick={() => onColumn?.(r)}
                    title={`${r.sub ?? r.label}: ${r.done}/${r.dots.length} ${kind === "cards" ? "sicher" : "richtig"}${onColumn && r.ids.length ? ". Antippen startet eine Extra-Runde" : ""}`}
                    className="mx-auto mt-1 flex w-4 items-start justify-center overflow-hidden text-left enabled:hover:opacity-80"
                    style={{ height: LABEL_H }}
                  >
                    <span className={`overflow-hidden text-ellipsis whitespace-nowrap text-xs ${skin.classic ? "font-bold" : ""}`} style={{ writingMode: "vertical-rl", transform: "rotate(180deg)", maxHeight: LABEL_H }}>
                      {r.label}
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {Object.entries(groupNotes).length > 0 && (
        <ul className={`mt-1 space-y-0.5 text-xs ${skin.faint}`}>
          {Object.entries(groupNotes).map(([g, t]) => (
            <li key={g}>
              {g}: {t}
            </li>
          ))}
        </ul>
      )}
      <p className={`mt-3 text-xs ${skin.muted}`}>
        {note}
        {hasWeight && (
          <span className="ml-3 inline-flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className={`inline-block h-2 w-3 rounded-sm ${skin.weight.exam}`} /> Klausurfragen
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`inline-block h-2 w-3 rounded-sm ${skin.weight.practice}`} /> Übungsfragen
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`inline-block h-[3px] w-3 rounded-full ${skin.prioDot.High}`} />
              <span className={`inline-block h-[3px] w-3 rounded-full ${skin.prioDot.Medium}`} />
              <span className={`inline-block h-[3px] w-3 rounded-full ${skin.prioDot.Low}`} /> Priorität hoch / mittel / niedrig
            </span>
          </span>
        )}
      </p>
    </div>
  );
}
