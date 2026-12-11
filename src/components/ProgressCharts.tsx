"use client";
import { useState } from "react";
import { dayBars, gaps, GUEST_EXAM_WEIGHT, questionRows, setRows, topicRows, type DotRow } from "@/lib/charts";
import type { QStat } from "@/lib/questions";
import type { CardState } from "@/lib/srs";
import type { Daily } from "@/lib/store";
import { DaysChart } from "./charts/DaysChart";
import { DotPlot } from "./charts/DotPlot";
import { ScatterPlot } from "./charts/ScatterPlot";
import { AURA, CLASSIC, type Skin } from "./charts/skin";
import { Tabs } from "./charts/Tabs";

type ViewId = "days" | "sets" | "topics" | "questions" | "graph";
type GraphBy = "topics" | "sets" | "questions";
type Data = { states: Record<string, CardState>; quiz: Record<string, QStat>; daily: Record<string, Daily>; today: string };
type Ctx = Data & { skin: Skin; onCram?: (title: string, ids: string[]) => void; order: "relevance" | "gap"; graphBy: GraphBy };

/**
 * Diagramme sind Module: jedes ist eine Ansicht mit Titel, Zusammenfassung und Zeichnung, alle bekommen dieselben Daten
 * und dieselbe Optik (`skin`). Ein weiteres Diagramm ist ein weiterer Eintrag in VIEWS.
 */
const VIEWS: { id: ViewId; label: string; intro: (c: Ctx) => string; render: (c: Ctx) => React.ReactNode }[] = [
  {
    id: "days",
    label: "Tage",
    intro: ({ daily, today }) => {
      const days = Object.values(daily).filter((d) => d.reviews > 0).length;
      const t = daily[today]?.reviews ?? 0;
      return days === 0 ? "Noch kein Lerntag. Der erste Balken ist der wichtigste." : `${days} ${days === 1 ? "Lerntag" : "Lerntage"} bisher${t ? `, heute schon ${t} Antworten` : ", heute noch keine Antwort"}. Ein Balken pro Tag bis zur Klausur.`;
    },
    render: ({ states, daily, today, skin }) => <DaysChart bars={dayBars(daily, states, today)} skin={skin} />,
  },
  {
    id: "sets",
    label: "Sets",
    intro: ({ states }) => {
      const rows = setRows(states);
      const started = rows.filter((r) => r.started > 0).length;
      const solid = rows.filter((r) => r.dots.length && r.done === r.dots.length).length;
      return `${started} von ${rows.length} Sets angefangen, ${solid} komplett sicher. Jeder Punkt ist eine Karte.`;
    },
    render: ({ states, skin, onCram }) => (
      <DotPlot
        rows={setRows(states)}
        skin={skin}
        kind="cards"
        weightLabel="Balken rechts: Fragen der bisherigen Klausuren zu den Themen dieser Woche."
        groupNotes={{ Gastvorträge: `${GUEST_EXAM_WEIGHT} Klausurfragen zu Gästen insgesamt, nicht auf einzelne Vorträge aufteilbar` }}
        onRow={onCram && ((r: DotRow) => onCram(r.sub ?? r.label, r.ids))}
      />
    ),
  },
  {
    id: "topics",
    label: "Themen",
    intro: ({ states }) => {
      const hi = topicRows(states).filter((r) => r.weight?.priority === "High");
      const ok = hi.filter((r) => r.dots.length && r.done / r.dots.length >= 0.5).length;
      return `Wie oft ein Thema in früheren Klausuren dran war und wie sicher du es kannst: ${ok} von ${hi.length} Themen mit hoher Priorität sitzen zu über der Hälfte.`;
    },
    render: ({ states, skin, onCram, order }) => (
      <DotPlot
        rows={topicRows(states, order)}
        skin={skin}
        kind="cards"
        weightLabel="Priorität und Balken: Fragen aus echten Klausuren und Übungssets zu diesem Thema (Auswertung der Altklausuren)."
        onRow={onCram && ((r: DotRow) => onCram(r.label, r.ids))}
      />
    ),
  },
  {
    id: "questions",
    label: "Fragen",
    intro: ({ quiz }) => {
      const rows = questionRows(quiz);
      const all = rows.reduce((n, r) => n + r.dots.length, 0);
      const seen = rows.reduce((n, r) => n + r.started, 0);
      const right = rows.reduce((n, r) => n + r.done, 0);
      return `${seen} von ${all} Prüfungsfragen beantwortet, ${right} zuletzt richtig. Jeder Punkt ist eine Frage.`;
    },
    render: ({ quiz, skin }) => (
      <DotPlot
        rows={questionRows(quiz)}
        skin={skin}
        kind="questions"
        weightLabel="Balken rechts: Fragen der bisherigen Klausuren zu den Themen dieser Woche."
        groupNotes={{ Gastvorträge: `${GUEST_EXAM_WEIGHT} Klausurfragen zu Gästen insgesamt` }}
      />
    ),
  },
  {
    id: "graph",
    label: "Graph",
    intro: ({ graphBy }) =>
      graphBy === "questions"
        ? "Jeder Punkt ist eine Prüfungsfrage: je höher, desto öfter hast du sie richtig beantwortet. Unten liegen die, die du noch nie gemacht hast."
        : "Jeder Punkt ist eine Karte: je höher, desto sicherer sitzt sie, die Farbe zeigt, wie du sie zuletzt bewertet hast. Unten liegen die, die du noch nie geübt hast. Gelb umrandet sind Karten, deren Inhalt so ähnlich schon in Klausuren gefragt wurde.",
    render: ({ states, quiz, skin, onCram, graphBy }) => {
      const cram = onCram && ((r: DotRow) => onCram(r.sub ?? r.label, r.ids));
      if (graphBy === "questions")
        return (
          <ScatterPlot
            columns={questionRows(quiz)}
            skin={skin}
            kind="questions"
            yLabel="Trefferquote"
            note="Höhe: Anteil deiner richtigen Antworten auf diese Frage. Farbe: letzte Antwort. Balken oben: Fragen der bisherigen Klausuren zu den Themen dieser Woche."
            groupNotes={{ Gastvorträge: `${GUEST_EXAM_WEIGHT} Klausurfragen zu Gästen insgesamt` }}
          />
        );
      return (
        <ScatterPlot
          columns={graphBy === "sets" ? setRows(states) : topicRows(states, "relevance")}
          skin={skin}
          kind="cards"
          yLabel="Sicherheit"
          note={
            graphBy === "sets"
              ? "Balken oben: Fragen der bisherigen Klausuren zu den Themen dieser Woche. Spaltenname antippen startet eine Extra-Runde."
              : "Balken oben: Fragen aus echten Klausuren und Übungssets zu diesem Thema, links die wichtigsten. Themenname antippen startet eine Extra-Runde."
          }
          groupNotes={graphBy === "sets" ? { Gastvorträge: `${GUEST_EXAM_WEIGHT} Klausurfragen zu Gästen insgesamt, nicht auf einzelne Vorträge aufteilbar` } : undefined}
          onColumn={cram}
        />
      );
    },
  },
];

/** Diagramm-Bereich im Fortschritts-Widget mit Umschalter und der „Nicht vergessen“-Liste. */
export function ProgressCharts({ states, quiz, daily, today, classic = false, onCram }: Data & { classic?: boolean; onCram?: (title: string, ids: string[]) => void }) {
  const skin = classic ? CLASSIC : AURA;
  const [view, setView] = useState<ViewId>("days");
  const [order, setOrder] = useState<"relevance" | "gap">("relevance");
  const [graphBy, setGraphBy] = useState<GraphBy>("topics");
  const open = gaps(states);
  const ctx: Ctx = { states, quiz, daily, today, skin, onCram, order, graphBy };
  const v = VIEWS.find((x) => x.id === view)!;

  return (
    <div className="mt-6 border-t border-fg/10 pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs value={view} onChange={setView} options={VIEWS.map((x) => ({ v: x.id, label: x.label }))} skin={skin} label="Diagramm wählen" className="w-full sm:w-[26rem]" />
        {view === "graph" && (
          <Tabs
            value={graphBy}
            onChange={setGraphBy}
            options={[
              { v: "topics", label: "Themen" },
              { v: "sets", label: "Sets" },
              { v: "questions", label: "Fragen" },
            ]}
            skin={skin}
            label="Daten im Graph"
            className="w-full sm:w-72"
          />
        )}
        {view === "topics" && (
          <Tabs
            value={order}
            onChange={setOrder}
            options={[
              { v: "relevance", label: "Nach Relevanz" },
              { v: "gap", label: "Größte Lücke" },
            ]}
            skin={skin}
            label="Reihenfolge"
            className="w-full sm:w-64"
          />
        )}
      </div>
      <p className={`mt-3 text-sm ${skin.muted}`}>{v.intro(ctx)}</p>
      <div className="mt-4">{v.render(ctx)}</div>

      <div className={`mt-6 ${skin.panel}`}>
        <h3 className={skin.classic ? "font-display text-lg font-extrabold" : "text-base"}>{open.length ? "Nicht vergessen" : "Nichts vergessen"}</h3>
        {open.length === 0 ? (
          <p className={`mt-1 text-sm ${skin.muted}`}>Jedes Set ist angefangen und kein wichtiges Thema ist dünn. Weiter so, jetzt nur noch festigen.</p>
        ) : (
          <>
            <p className={`mt-1 text-sm ${skin.muted}`}>Sets ohne einen Versuch und Themen, die oft in Klausuren vorkamen, aber noch wackeln. Antippen startet eine Extra-Runde.</p>
            <ul className="mt-3 flex flex-wrap gap-2">
              {open.map((g) => (
                <li key={`${g.tone}-${g.key}`}>
                  <button
                    type="button"
                    disabled={!onCram || !g.ids.length}
                    onClick={() => onCram?.(g.title, g.ids)}
                    className={`rounded-2xl px-3.5 py-2 text-left text-sm leading-tight transition active:scale-[0.98] ${g.tone === "missing" ? skin.chip.missing : skin.chip.thin}`}
                  >
                    <span className="block font-medium">{g.title}</span>
                    <span className="block text-xs opacity-80">{g.note}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
