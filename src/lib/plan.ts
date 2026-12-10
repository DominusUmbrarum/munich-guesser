import data from "./cards.json";

export type Deck = { id: string; week: number; guest: boolean; title: string };
export type Card = { id: string; deck: string; front: string; back: string; exam: string; topic: string };

export const DECKS = data.decks as Deck[];
export const CARDS = data.cards as Card[]; // in Lernreihenfolge: Vorlesung, dann Gastvortrag, Woche für Woche
export const CARD_INDEX = new Map(CARDS.map((c, i) => [c.id, i]));

export function deckLabel(d: Deck): string {
  return d.guest ? `Woche ${d.week} · Gast: ${d.title}` : `Woche ${d.week} · ${d.title}`;
}
export const DECK_BY_ID = new Map(DECKS.map((d) => [d.id, d]));

export type CramKind = "exam" | "weak" | "all";
export type PlanDay = {
  day: string; // YYYY-MM-DD
  title: string;
  newCards: number; // neue Karten an diesem Tag
  tasks: string[];
  cram?: CramKind; // Extra-Runde, die an diesem Tag dran ist
  exam?: boolean;
  color: string; // Tagesfarbe: an den Karten und im Lernplan dieselbe
  from: number; // erste Karte (Index in CARDS), die an diesem Tag neu dazukommt
  to: number; // hinter der letzten
};

// Neue Karten: gleichmäßig auf 7.–13.12. verteilt, in Lernreihenfolge (Vorlesung, dann Gastvortrag).
/** Jeder Lerntag hat seine Farbe, damit man einer Karte ansieht, an welchem Tag sie dran war. */
const DAY_COLORS = ["#F0357F", "#FF6B2C", "#F2B01E", "#4FC98F", "#2FC4E0", "#4C6BFF", "#A56BFF"];
const QUIET_COLOR = "#B9B6AE";

const NEW_DAYS = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"];

function shortDeck(d: Deck): string {
  return d.guest ? `Gast ${d.title}` : `W${d.week} ${d.title}`;
}

/** Titel aus den Stapeln, die in einem Kartenbereich liegen, z. B. „W1 Intro… (Rest) + Gast Streavent & Medea“. */
function rangeTitle(from: number, to: number): string {
  const parts: string[] = [];
  for (const d of DECKS) {
    const idx = CARDS.map((c, i) => (c.deck === d.id ? i : -1)).filter((i) => i >= 0);
    const inRange = idx.filter((i) => i >= from && i < to).length;
    if (!inRange) continue;
    const label = shortDeck(d);
    if (inRange === idx.length) parts.push(label);
    else parts.push(`${label} (${idx[0] >= from ? "Anfang" : idx[idx.length - 1] < to ? "Rest" : "Mitte"})`);
  }
  return parts.join(" + ");
}

function buildPlan(): PlanDay[] {
  const days: PlanDay[] = [];
  let from = 0;
  NEW_DAYS.forEach((day, i) => {
    const to = Math.round((CARDS.length * (i + 1)) / NEW_DAYS.length);
    const n = to - from;
    const tasks = i === 0 ? [`${n} neue Karten`, "Heute zählt nur der Start"] : ["Alle fälligen Wiederholungen", `${n} neue Karten`];
    if (i === 3) tasks.push("Extra: Schwache Karten (5 Min)");
    if (i === NEW_DAYS.length - 1) tasks.push("Danach kennst du jede Karte");
    days.push({ day, title: rangeTitle(from, to), newCards: n, tasks, color: DAY_COLORS[i % DAY_COLORS.length], from, to });
    from = to;
  });
  days.push(
    { day: "2026-12-14", title: "Klausur-Fokus & Schwachstellen", newCards: 0, cram: "exam", tasks: ["Alle fälligen Wiederholungen", "Extra-Runde „Klausur-Fokus“", "Extra-Runde „Schwache Karten“ bis alle sitzen"], color: QUIET_COLOR, from: CARDS.length, to: CARDS.length },
    { day: "2026-12-15", title: "Generalprobe", newCards: 0, cram: "all", tasks: ["Alle fälligen Wiederholungen", "Extra-Runde „Alles“: jede Karte einmal", "Früh schlafen"], color: QUIET_COLOR, from: CARDS.length, to: CARDS.length },
    { day: "2026-12-16", title: "Klausur", newCards: 0, exam: true, tasks: ["Morgens nur die fälligen Karten (max. 15 Min)", "Frühstücken, rechtzeitig los – du bist vorbereitet"], color: QUIET_COLOR, from: CARDS.length, to: CARDS.length },
  );
  return days;
}

/** Lernplan bis zur Klausur am Mittwoch, 16.12.2026. */
export const PLAN: PlanDay[] = buildPlan();

/** Wie viele neue Karten laut Plan bis einschließlich `day` eingeführt sein sollen. */
export function plannedNewUntil(day: string): number {
  let n = 0;
  for (const p of PLAN) if (p.day <= day) n += p.newCards;
  return Math.min(n, CARDS.length);
}

/** Tage mit neuen Karten ab `day` (inklusive). */
export function newDaysFrom(day: string): number {
  return PLAN.filter((p) => p.newCards > 0 && p.day >= day).length;
}

export function planFor(day: string): PlanDay | undefined {
  return PLAN.find((p) => p.day === day);
}

/** An welchem Plantag eine Karte zum ersten Mal dran ist (und damit ihre Farbe). */
export function dayOfCard(id: string): PlanDay | undefined {
  const i = CARD_INDEX.get(id);
  if (i === undefined) return undefined;
  return PLAN.find((p) => i >= p.from && i < p.to);
}

/** Neue Karten eines Plan-Tages (leer an Tagen ohne neue Karten). */
export function cardsOfDay(day: string): Card[] {
  const p = planFor(day);
  return p ? CARDS.slice(p.from, p.to) : [];
}
