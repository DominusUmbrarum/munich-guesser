"use client";
import { useEffect, useState } from "react";
import { activityText, isLive, nudge, rank, visibleRows, type LbKind, type LbTab } from "@/lib/leaderboard";
import { useLeaderboard } from "@/lib/useLeaderboard";
import { Seg, Switch } from "./ui";

const LIMIT = 6;
const KINDS: { v: LbKind; label: string; unit: string }[] = [
  { v: "all", label: "Gesamt", unit: "Antworten" },
  { v: "cards", label: "Karten", unit: "Karten" },
  { v: "quiz", label: "Prüfungsfragen", unit: "Prüfungsfragen" },
];

/** Bestenliste mit Live-Aktivität. `classic` wählt die Optik des ursprünglichen Designs. */
export function Leaderboard({ uid, refreshKey, classic = false, className = "" }: { uid: string; refreshKey: number; classic?: boolean; className?: string }) {
  const { rows, failed, now: fetched, setHidden } = useLeaderboard(uid, refreshKey);
  const [tab, setTab] = useState<LbTab>("today");
  const [kind, setKind] = useState<LbKind>("all");
  const [expanded, setExpanded] = useState(false);
  // Die Uhr tickt mit, damit „gerade eben“ und der Live-Punkt auch zwischen zwei Abrufen stimmen.
  const [now, setNow] = useState(fetched);
  useEffect(() => setNow(fetched), [fetched]);
  useEffect(() => {
    const iv = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(iv);
  }, []);

  const ranked = rows ? rank(rows, tab, kind) : [];
  const { rows: shown, hidden: more } = visibleRows(ranked, LIMIT, expanded);
  const max = Math.max(1, ...ranked.map((r) => r.value));
  const liveCount = rows ? rows.filter((r) => !r.is_me && isLive(r, now)).length : 0;
  const me = rows?.find((r) => r.is_me);
  const line = rows ? nudge(rows, now, kind) : null;

  const t = classic
    ? {
        box: "cl-glass p-5",
        h2: "font-display text-2xl font-extrabold",
        muted: "text-white/60 font-bold",
        row: "rounded-2xl px-3 py-2.5",
        meRow: "bg-brezn/15 ring-2 ring-brezn",
        bar: "bg-white/10",
        fill: "bg-isar",
        fillMe: "bg-brezn",
        live: "bg-wiesn",
        nudge: "rounded-2xl bg-isar/25 px-4 py-2.5 text-sm font-bold text-isar-light",
        tabOn: "bg-brezn text-night",
        tabOff: "bg-white/10 text-white hover:bg-white/20",
        link: "font-bold text-isar-light underline",
      }
    : {
        box: "glass p-5 sm:p-6",
        h2: "text-xl font-light",
        muted: "text-ink/60",
        row: "rounded-2xl px-3 py-2.5",
        meRow: "bg-fg/[0.08] shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.12)]",
        bar: "bg-fg/10",
        fill: "bg-ink/35",
        fillMe: "bg-sage",
        live: "bg-sage",
        nudge: "rounded-2xl bg-shade/30 px-4 py-2.5 text-sm text-marker-ink backdrop-blur",
        tabOn: "",
        tabOff: "",
        link: "text-ink/70 underline underline-offset-2 hover:text-ink",
      };

  return (
    <section className={`${t.box} ${className}`} aria-label="Bestenliste">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div>
          <h2 className={t.h2}>{classic ? "🏆 Bestenliste" : "Bestenliste"}</h2>
          <p className={`mt-0.5 flex items-center gap-2 text-sm ${t.muted}`}>
            <span className="relative flex h-2 w-2" aria-hidden>
              {liveCount > 0 && <span className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-60 ${t.live}`} />}
              <span className={`relative inline-flex h-2 w-2 rounded-full ${liveCount > 0 ? t.live : "bg-fg/25"}`} />
            </span>
            {liveCount === 0 ? "gerade niemand sonst am Lernen" : liveCount === 1 ? "1 weitere Person lernt gerade" : `${liveCount} weitere lernen gerade`}
          </p>
        </div>
        <div className="flex flex-col items-start gap-2 sm:items-end">
          {classic ? (
            <div className="flex gap-1.5" role="radiogroup" aria-label="Zeitraum">
              {(["today", "total"] as const).map((v) => (
                <button key={v} role="radio" aria-checked={tab === v} onClick={() => setTab(v)} className={`cl-chip transition ${tab === v ? t.tabOn : t.tabOff}`}>
                  {v === "today" ? "Heute" : "Gesamt"}
                </button>
              ))}
            </div>
          ) : (
            <Seg<LbTab>
              value={tab}
              onChange={setTab}
              label="Zeitraum"
              className="w-44"
              options={[
                { v: "today", label: "Heute" },
                { v: "total", label: "Gesamt" },
              ]}
            />
          )}
          {classic ? (
            <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kategorie">
              {KINDS.map((k) => (
                <button key={k.v} role="radio" aria-checked={kind === k.v} onClick={() => setKind(k.v)} className={`cl-chip transition ${kind === k.v ? t.tabOn : t.tabOff}`}>
                  {k.label}
                </button>
              ))}
            </div>
          ) : (
            <Seg<LbKind> value={kind} onChange={setKind} label="Kategorie" className="w-full sm:w-72" options={KINDS.map((k) => ({ v: k.v, label: k.label }))} />
          )}
        </div>
      </div>

      {failed && !rows ? (
        <p className={`mt-5 text-sm ${t.muted}`}>Bestenliste gerade nicht erreichbar.</p>
      ) : !rows ? (
        <p className={`mt-5 text-sm ${t.muted}`}>lädt…</p>
      ) : (
        <>
          {line && <p className={`mt-4 ${t.nudge}`}>{line}</p>}
          <ol className="mt-3 space-y-1">
            {shown.map((r) => {
              const live = !r.is_me && isLive(r, now);
              return (
                <li key={r.username} className={`${t.row} ${r.is_me ? t.meRow : ""}`}>
                  <div className="flex items-center gap-3">
                    <span className={`w-6 shrink-0 text-center text-sm tabular-nums ${r.rank === 1 ? "font-bold" : t.muted}`}>{r.rank === 1 ? "🥇" : r.rank ?? "–"}</span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[15px]">
                        <span className="truncate">{r.is_me ? `${r.username} (du)` : r.username}</span>
                        {live && <span className={`h-2 w-2 shrink-0 animate-pulse rounded-full ${t.live}`} title="lernt gerade" />}
                        {r.streak >= 2 && (
                          <span className={`shrink-0 text-xs tabular-nums ${t.muted}`} title={`${r.streak} Tage Serie`}>
                            🔥 {r.streak}
                          </span>
                        )}
                      </div>
                      <div className={`text-xs leading-snug ${t.muted}`}>
                        {r.is_me && r.hidden ? "nur für dich sichtbar" : activityText(r, now)} · {tab === "today" ? `${r.cards_seen_today} Karten heute` : `${r.cards_started} Karten`} gesehen
                      </div>
                    </div>
                    <span className="shrink-0 text-right text-lg font-light tabular-nums leading-none">
                      {r.value}
                      <span className={`block text-[10px] ${t.muted}`}>{tab === "today" ? "heute" : "gesamt"}</span>
                    </span>
                  </div>
                  <div className={`mt-2 h-[3px] overflow-hidden rounded-full ${t.bar}`} aria-hidden>
                    <div className={`h-full rounded-full transition-[width] duration-500 ${r.is_me ? t.fillMe : t.fill}`} style={{ width: `${(r.value / max) * 100}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
          {(more > 0 || expanded) && ranked.length > LIMIT && (
            <button onClick={() => setExpanded((v) => !v)} className={`mt-2 px-3 text-sm ${t.link}`}>
              {expanded ? "weniger anzeigen" : `alle ${ranked.length} anzeigen`}
            </button>
          )}
          {me && (
            <div className="mt-4 flex items-center gap-4 border-t border-fg/10 pt-4">
              <div className="min-w-0 flex-1">
                <div className="text-sm">In der Bestenliste zeigen</div>
                <div className={`text-xs leading-snug ${t.muted}`}>{me.hidden ? "Andere sehen dich nicht." : "Andere sehen deinen Namen und deine Zähler, nie deine Antworten."}</div>
              </div>
              <Switch checked={!me.hidden} onChange={(v) => void setHidden(!v)} label="In der Bestenliste zeigen" />
            </div>
          )}
        </>
      )}
    </section>
  );
}
