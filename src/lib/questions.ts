import raw from "./questions.json";
import feeb from "./feeb.json";
import alt from "./alt.json";

export type Kind = "exam" | "practice" | "feeb" | "alt";
export type Question = {
  id: string;
  kind: Kind;
  topic: string; // w1..w7 oder g (Gastvorträge)
  sub: string; // bei Gastvorträgen der Name
  q: string;
  opts: string[];
  ans: number;
  why: string;
  src: string;
};

export const QUESTIONS = [...(raw as Question[]), ...(feeb as Question[]), ...(alt as Question[])];

export const TOPICS = [
  { id: "w1", label: "Woche 1", sub: "Intro & Personality" },
  { id: "w2", label: "Woche 2", sub: "Opportunity & Effectuation" },
  { id: "w3", label: "Woche 3", sub: "Design Thinking" },
  { id: "w4", label: "Woche 4", sub: "Business Models" },
  { id: "w5", label: "Woche 5", sub: "Finance & Teams" },
  { id: "w6", label: "Woche 6", sub: "Strategy & Growth" },
  { id: "w7", label: "Woche 7", sub: "Sustainable & Social" },
  { id: "g", label: "Gäste", sub: "Alle Gastvorträge" },
] as const;

export type KindChoice = Kind | "both";
export type QuizConfig = {
  mode: "topic" | "random"; // nach Thema oder zufällig aus allen Wochen
  kind: KindChoice; // nur Übung, nur echte Klausur oder beides
  topics: string[]; // nur im Themen-Modus
  focus: "all" | "open"; // alle oder nur ungelöste (nie richtig beantwortet / zuletzt falsch)
  count: number; // 0 = alle
};

export const DEFAULT_QUIZ: QuizConfig = { mode: "random", kind: "both", topics: [], focus: "all", count: 20 };

export type QStat = { ok: number; bad: number; last: boolean; updated: number };

export function shuffle<T>(a: T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

/** Alle Fragen, die zur Auswahl passen (noch nicht gemischt/gekürzt). */
export function matching(cfg: QuizConfig, stats: Record<string, QStat>): Question[] {
  return QUESTIONS.filter((q) => {
    if (cfg.kind !== "both" && q.kind !== cfg.kind) return false;
    if (cfg.mode === "topic" && !cfg.topics.includes(q.topic)) return false;
    if (cfg.focus === "open") {
      const s = stats[q.id];
      if (s && s.last) return false;
    }
    return true;
  });
}

/** Zufällig gemischt; bei „alle“ sind die Fragenarten gleichmäßig verteilt. */
export function buildQuiz(cfg: QuizConfig, stats: Record<string, QStat>): Question[] {
  const pool = matching(cfg, stats);
  const n = cfg.count > 0 ? cfg.count : pool.length;
  if (cfg.kind !== "both") return shuffle(pool).slice(0, n);
  // reihum aus den Töpfen ziehen (Klausur, Übung, FEEB), solange noch welche voll sind
  const bins = KINDS.map((k) => shuffle(pool.filter((q) => q.kind === k))).filter((b) => b.length);
  const out: Question[] = [];
  for (let i = 0; out.length < n && bins.some((b) => b.length); i++) {
    const b = bins[i % bins.length];
    if (b.length) out.push(b.pop()!);
  }
  return shuffle(out);
}

export const KINDS: Kind[] = ["exam", "practice", "alt", "feeb"];
export const KIND_LABEL: Record<Kind, string> = { exam: "Echte Klausur", practice: "Übung", feeb: "FEEB", alt: "Altklausur" };
