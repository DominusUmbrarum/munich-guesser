/** Bestenliste und Live-Aktivität: reine Hilfsfunktionen (ohne Supabase), damit sie testbar bleiben. */

export type LbRow = {
  username: string;
  is_me: boolean;
  hidden: boolean;
  reviews_today: number;
  reviews_total: number;
  streak: number;
  cards_started: number;
  /** Prüfungsfragen (Teilmenge von reviews_*); fehlt, solange die Migration 0009 nicht eingespielt ist. */
  quiz_today?: number;
  quiz_total?: number;
  cards_seen_today: number;
  last_active: string | null;
  last_kind: "card" | "quiz" | null;
};
export type LbTab = "today" | "total";
/** Karten, Prüfungsfragen oder beides zusammen. */
export type LbKind = "cards" | "quiz" | "all";
export type Ranked = LbRow & { rank: number | null; value: number };

/** Zähler einer Person je Kategorie und Zeitraum. Karten = Alle − Prüfungsfragen. */
export function metric(r: LbRow, tab: LbTab, kind: LbKind): number {
  const all = tab === "today" ? r.reviews_today : r.reviews_total;
  if (kind === "all") return all;
  const quiz = Math.min(all, (tab === "today" ? r.quiz_today : r.quiz_total) ?? 0);
  return kind === "quiz" ? quiz : all - quiz;
}

/** Wer in den letzten Minuten etwas beantwortet hat, gilt als „lernt gerade“. */
export const LIVE_MINUTES = 5;

export function minutesAgo(iso: string | null, now: number): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  return Number.isFinite(t) ? Math.max(0, Math.floor((now - t) / 60_000)) : null;
}

export function isLive(r: LbRow, now: number): boolean {
  const m = minutesAgo(r.last_active, now);
  return m !== null && m < LIVE_MINUTES;
}

/** Sortiert nach Tab; gleiche Werte teilen sich den Rang, Nullen bekommen keinen. */
export function rank(rows: LbRow[], tab: LbTab, kind: LbKind = "all"): Ranked[] {
  const value = (r: LbRow) => metric(r, tab, kind);
  const sorted = [...rows].sort(
    (a, b) =>
      value(b) - value(a) ||
      metric(b, "total", kind) - metric(a, "total", kind) ||
      b.streak - a.streak ||
      a.username.localeCompare(b.username, "de"),
  );
  let prev = -1;
  let prevRank = 0;
  return sorted.map((r, i) => {
    const v = value(r);
    if (v !== prev) {
      prev = v;
      prevRank = i + 1;
    }
    return { ...r, value: v, rank: v > 0 ? prevRank : null };
  });
}

/** Die ersten `limit` Plätze; die eigene Zeile bleibt immer sichtbar. */
export function visibleRows(ranked: Ranked[], limit: number, expanded: boolean): { rows: Ranked[]; hidden: number } {
  if (expanded || ranked.length <= limit) return { rows: ranked, hidden: 0 };
  const top = ranked.slice(0, limit);
  const me = ranked.find((r) => r.is_me);
  if (me && !top.includes(me)) top[limit - 1] = me;
  return { rows: top, hidden: ranked.length - limit };
}

function agoShort(min: number): string {
  if (min < 2) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  if (min < 60 * 24) return `vor ${Math.floor(min / 60)} Std.`;
  const d = Math.floor(min / 60 / 24);
  return d === 1 ? "gestern" : `vor ${d} Tagen`;
}

/** Zeile unter dem Namen: was macht die Person gerade, oder wann war sie zuletzt da. */
export function activityText(r: LbRow, now: number): string {
  const m = minutesAgo(r.last_active, now);
  if (m === null) return "noch nicht gestartet";
  if (m < LIVE_MINUTES) return r.last_kind === "quiz" ? "löst gerade Prüfungsfragen" : "lernt gerade Karten";
  return `zuletzt ${agoShort(m)}`;
}

/** Kurzer Anstupser über der Liste. Null, wenn es nichts Sinnvolles zu sagen gibt. */
export function nudge(rows: LbRow[], now: number, kind: LbKind = "all"): string | null {
  const me = rows.find((r) => r.is_me);
  if (!me) return null;
  const others = rows.filter((r) => !r.is_me && !r.hidden);
  const live = others.filter((r) => isLive(r, now));
  const mine = metric(me, "today", kind);
  const best = others.reduce((m, r) => Math.max(m, metric(r, "today", kind)), 0);
  if (mine > 0 && mine > best) return "Du führst heute. Halte die Spitze!";
  if (best > mine && best > 0) {
    const gap = best - mine;
    return `Nur noch ${gap} ${gap === 1 ? "Antwort" : "Antworten"} bis zur Spitze heute.`;
  }
  if (live.length === 1) return `${live[0].username} lernt gerade. Steig mit ein!`;
  if (live.length > 1) return `${live.length} Leute lernen gerade. Steig mit ein!`;
  if (mine === 0) return "Noch niemand war heute dran. Mach den ersten Schritt!";
  return null;
}
