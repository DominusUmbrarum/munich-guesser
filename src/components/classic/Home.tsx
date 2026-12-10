"use client";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { isWeak } from "@/lib/tags";
import { CARDS, DECKS, PLAN, cardsOfDay, deckLabel, plannedNewUntil, type CramKind, type Deck, type PlanConfig, type PlanDay } from "@/lib/plan";
import { counts, dueInfo, dueLabel, unseenIn } from "@/lib/queue";
import { EXAM_DAY, dayKey, daysUntilExam, isSolid, parseDay, type CardState } from "@/lib/srs";
import type { Daily, SyncStatus } from "@/lib/store";
import { CityBackdrop } from "./CityBackdrop";
import { Logo } from "./Login";
import { Leaderboard } from "../Leaderboard";
import { PlanSheet } from "../PlanSheet";
import { Progress } from "../Progress";
import { QuizSetup } from "./QuizSetup";
import type { QStat, QuizConfig } from "@/lib/questions";
import type { Session } from "./Study";
import { getSoundSettings, play, subscribeSound, updateSoundSettings } from "@/lib/sound";
import { DesignSwitch } from "./DesignSwitch";
import { ExamTile } from "../ExamTile";
import { Radar } from "../Radar";
import { Button, Ring } from "./ui";

const SERVER_SOUND = { volume: 0.7, muted: false };

const WEEKDAY = new Intl.DateTimeFormat("de-DE", { weekday: "short" });
const DATE = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "2-digit" });

const PEP = [
  "Jeden Tag ein Stück. Das ist der ganze Trick.",
  "20 Minuten heute sparen dir 2 Stunden Panik später.",
  "Du musst nicht motiviert sein, du musst nur anfangen.",
  "Kleine Häppchen, große Wirkung. Los!",
  "Future You wird so dankbar sein.",
  "Einmal wischen, schon bist du drin.",
];

function countdownLine(days: number): string {
  if (days > 9) return "Genug Zeit, wenn du jetzt dranbleibst.";
  if (days > 5) return "Halbzeit naht. Jeder Tag zählt doppelt.";
  if (days > 2) return "Endspurt! Jetzt wird gefestigt.";
  if (days === 2) return "Übermorgen. Du bist bereit, wir polieren nur noch.";
  if (days === 1) return "Morgen ist es so weit. Generalprobe und dann schlafen!";
  return "";
}

function streakOf(daily: Record<string, Daily>, now: number): number {
  let n = 0;
  const d = new Date(now);
  if (!daily[dayKey(d)]?.reviews) d.setDate(d.getDate() - 1); // heute noch offen: Serie zählt bis gestern
  while (daily[dayKey(d)]?.reviews) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

export function cramIds(kind: CramKind | `deck:${string}`, states: Record<string, CardState>): string[] {
  const seen = CARDS.filter((c) => states[c.id] && states[c.id].phase !== "new");
  if (kind === "all") return CARDS.map((c) => c.id);
  if (kind === "exam") {
    const pool = seen.filter((c) => c.exam);
    return (pool.length ? pool : CARDS.filter((c) => c.exam)).map((c) => c.id);
  }
  if (kind === "weak") {
    return seen
      .filter((c) => isWeak(states[c.id]))
      .map((c) => c.id);
  }
  const deck = kind.slice(5);
  return CARDS.filter((c) => c.deck === deck).map((c) => c.id);
}

const CRAM_TITLE: Record<CramKind, string> = { exam: "🎯 Klausur-Fokus", weak: "🩹 Schwache Karten", all: "🔁 Alles einmal" };

export function Home({
  uid,
  username,
  isAdmin,
  states,
  daily,
  status,
  extra,
  quiz,
  typed,
  onTyped,
  autoRate,
  onAutoRate,
  onStart,
  onQuiz,
  onExam,
  onSignOut,
  planConfig,
  regDay,
  onPlanConfig,
}: {
  uid: string;
  username: string;
  isAdmin: boolean;
  states: Record<string, CardState>;
  daily: Record<string, Daily>;
  status: SyncStatus;
  extra: number;
  quiz: Record<string, QStat>;
  typed: boolean;
  onTyped: (v: boolean) => void;
  autoRate: boolean;
  onAutoRate: (v: boolean) => void;
  onQuiz: (c: QuizConfig) => void;
  onExam: () => void;
  onStart: (s: Session) => void;
  onSignOut: () => void;
  planConfig: PlanConfig;
  regDay?: string;
  onPlanConfig: (c: PlanConfig) => void;
}) {
  const now = Date.now();
  const today = dayKey(now);
  const days = daysUntilExam(now);
  const c = counts(states, now, extra);
  const doneToday = daily[today]?.reviews ?? 0;
  const left = c.newLeft + c.learn + c.review;
  const streak = streakOf(daily, now);
  const solid = CARDS.filter((x) => isSolid(states[x.id])).length;
  const introduced = CARDS.filter((x) => states[x.id] && states[x.id].phase !== "new").length;
  const readiness = Math.round((solid / CARDS.length) * 100);
  const todayPlan = PLAN.find((p) => p.day === today);
  const [pep, setPep] = useState(PEP[0]);
  useEffect(() => setPep(PEP[Math.floor(Math.random() * PEP.length)]), []);
  const [showAllPlan, setShowAllPlan] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [selDay, setSelDay] = useState(() => (PLAN.find((p) => p.day >= today) ?? PLAN[PLAN.length - 1]).day);
  const sound = useSyncExternalStore(subscribeSound, getSoundSettings, () => SERVER_SOUND);

  // Eingeführte Karten je Tag (für die Plan-Häkchen)
  const introducedBy = useMemo(() => {
    const firsts = CARDS.map((x) => states[x.id]?.first).filter((f): f is number => f != null).map((f) => dayKey(f));
    return (day: string) => firsts.filter((f) => f <= day).length;
  }, [states]);

  const behind = Math.max(0, plannedNewUntil(dayKey(now - 86_400_000)) - introducedBy(dayKey(now - 86_400_000)));

  // Vorschau-Modus: Karten nur ansehen, ohne Bewertung (nichts wird gespeichert, zählt nicht fürs Leaderboard)
  const [peek, setPeek] = useState(false);
  const startIds = (title: string, ids: string[]) => {
    const live = ids.filter((id) => !states[id]?.deleted);
    if (live.length) onStart(peek ? { kind: "cram", title: `Vorschau · ${title}`, ids: live, preview: true } : { kind: "cram", title, ids: live });
  };
  const startCram = (kind: CramKind | `deck:${string}`, title: string) => startIds(title, cramIds(kind, states));

  // Wochen-Set: normales Anki-Lernen nur mit den Karten dieses Stapels (Intervalle, Wiederholung, Lernstand). Ist nichts offen, bleibt eine Extra-Runde ohne Wertung.
  const startDeck = (d: Deck) => {
    const ids = CARDS.filter((x) => x.deck === d.id).map((x) => x.id);
    const open = ids.some((id) => !states[id]?.deleted && (!states[id] || states[id].phase === "new")) || dueInfo(states, ids, now).due > 0;
    if (open && !peek) onStart({ kind: "srs", deck: d.id, title: deckLabel(d) });
    else startIds(peek ? deckLabel(d) : `${deckLabel(d)} · Extra-Runde`, ids);
  };
  const peekToggle = (
    <button
      onClick={() => setPeek(!peek)}
      className={`mt-3 flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] ${peek ? "border-brezn bg-brezn/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`}
    >
      <span className="text-2xl">👀</span>
      <span className="min-w-0 flex-1">
        <span className="block font-display text-lg font-extrabold leading-tight">Vorschau-Modus</span>
        <span className="block text-xs font-bold text-white/60">Karten nur ansehen: ohne Bewertung, ohne Timer, zählt nicht fürs Leaderboard.</span>
      </span>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${peek ? "bg-wiesn" : "bg-white/20"}`}>
        <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${peek ? "left-[22px]" : "left-0.5"}`} />
      </span>
    </button>
  );

  const syncDot = { loading: "bg-white/40", synced: "bg-wiesn", pending: "bg-brezn", offline: "bg-hit" }[status];
  const syncText = { loading: "lädt…", synced: "gespeichert", pending: "speichert…", offline: "offline – wird später gespeichert" }[status];

  // Start bei einem anderen Plan-Tag: dessen noch ungesehene Karten lernen (sind alle gesehen: wiederholen)
  const planNo = (p: PlanDay) => PLAN.filter((x) => x.newCards > 0).findIndex((x) => x.day === p.day) + 1;
  const startPlanDay = (p: PlanDay) => {
    const title = `Tag ${planNo(p)} · ${p.title}`;
    if (unseenIn(states, p).length > 0 && !peek) onStart({ kind: "srs", day: p.day, title });
    else startIds(title, cardsOfDay(p.day).map((x) => x.id));
  };

  const visiblePlan = showAllPlan ? PLAN : PLAN.filter((p) => p.day >= today).slice(0, 4);

  return (
    <main className="flex min-h-dvh w-full min-w-0 flex-col gap-5 p-4 pb-12 pt-[max(env(safe-area-inset-top),1rem)] sm:p-6 lg:px-8">
      <CityBackdrop />
      <header className="flex items-center justify-between gap-3">
        <Logo small />
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-1.5 text-xs font-bold text-white/60 sm:flex">
            <span className={`h-2 w-2 rounded-full ${syncDot}`} /> {syncText}
          </span>
          <span className={`h-2.5 w-2.5 rounded-full sm:hidden ${syncDot}`} title={syncText} />
          {isAdmin && (
            <a href="/fortschritt" className="rounded-full bg-brezn px-4 py-2 text-sm font-extrabold text-night transition hover:brightness-105 active:scale-95">
              📊 Alle Nutzer
            </a>
          )}
          <button onClick={onSignOut} className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold transition hover:bg-white/20 active:scale-95">
            {username} · Abmelden
          </button>
        </div>
      </header>

      <div className="gap-5 lg:columns-2 2xl:columns-3 [&>*]:mb-5 [&>*]:break-inside-avoid">
        {/* Countdown */}
        <motion.section
          initial={{ y: 20, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-hit to-[#FF8A5B] p-6 shadow-pop"
        >
          <div className="absolute -right-6 -top-6 text-[9rem] opacity-20">⏳</div>
          {days > 0 ? (
            <>
              <div className="text-sm font-extrabold uppercase tracking-wider text-white/80">E-Ship-Klausur · {new Intl.DateTimeFormat("de-DE", { weekday: "short", day: "numeric", month: "numeric" }).format(new Date(parseDay(EXAM_DAY)))}</div>
              <div className="mt-1 font-display text-6xl font-extrabold leading-none sm:text-7xl">
                {days} {days === 1 ? "Tag" : "Tage"}
              </div>
              <p className="mt-2 font-bold text-white/90">{countdownLine(days)}</p>
            </>
          ) : days === 0 ? (
            <>
              <div className="font-display text-5xl font-extrabold">Heute ist Klausur! 💪</div>
              <p className="mt-2 font-bold">Du hast {solid} von {CARDS.length} Karten drauf. Atmen, lesen, abliefern.</p>
            </>
          ) : (
            <>
              <div className="font-display text-5xl font-extrabold">Klausur geschafft 🎉</div>
              <p className="mt-2 font-bold">Stolz auf dich. Die Karten bleiben hier, falls du sie nochmal brauchst.</p>
            </>
          )}
        </motion.section>

        {/* Heute */}
        <motion.section initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.05 }} className="cl-glass p-5">
          <div className="flex items-center gap-5">
            <Ring value={left === 0 ? 1 : doneToday / (doneToday + left)} size={112}>
              <div>
                <div className="font-display text-3xl font-extrabold leading-none">{left === 0 ? "✓" : left}</div>
                <div className="text-xs font-bold text-white/60">{left === 0 ? "fertig" : "übrig"}</div>
              </div>
            </Ring>
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl font-extrabold leading-tight">{left === 0 ? "Für heute geschafft!" : "Heute dran"}</h2>
              <div className="mt-1 flex flex-wrap gap-2 text-sm font-extrabold">
                <span className="cl-chip bg-isar/30 text-isar-light">{c.newLeft} neu</span>
                <span className="cl-chip bg-hit/25 text-[#FF9AAE]">{c.learn} lernen</span>
                <span className="cl-chip bg-wiesn/20 text-wiesn">{c.review} fällig</span>
              </div>
              <p className="mt-2 text-sm font-bold text-white/60">{left === 0 ? "Lust auf mehr? Unten gibt's Extra-Runden." : pep}</p>
            </div>
          </div>
          {behind > 0 && (
            <p className="mt-3 rounded-2xl bg-brezn/15 px-3 py-2 text-sm font-bold text-brezn">
              {behind} Karten von gestern sind noch offen. Kein Stress, die sind heute einfach mit dabei.
            </p>
          )}
          <button
            onClick={() => onTyped(!typed)}
            className={`mt-4 flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] ${typed ? "border-brezn bg-brezn/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`}
          >
            <span className="text-2xl">✍️</span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg font-extrabold leading-tight">Antworten eintippen</span>
              <span className="block text-xs font-bold text-white/60">Du schreibst, die KI prüft in eigenen Worten. Gilt für Lernen und Extra-Runden.</span>
            </span>
            <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${typed ? "bg-wiesn" : "bg-white/20"}`}>
              <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${typed ? "left-[22px]" : "left-0.5"}`} />
            </span>
          </button>
          {typed && (
            <button
              onClick={() => onAutoRate(!autoRate)}
              className={`mt-2 flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] ${autoRate ? "border-brezn bg-brezn/15" : "border-white/10 bg-white/5 hover:bg-white/10"}`}
            >
              <span className="text-2xl">🤖</span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-lg font-extrabold leading-tight">KI bewertet für mich</span>
                <span className="block text-xs font-bold text-white/60">
                  {autoRate ? "Die KI wählt die Ecke und übernimmt sie automatisch." : "Die KI prüft nur und gibt Feedback. Die Ecke wählst du selbst."}
                </span>
              </span>
              <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${autoRate ? "bg-wiesn" : "bg-white/20"}`}>
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${autoRate ? "left-[22px]" : "left-0.5"}`} />
              </span>
            </button>
          )}
          <Button size="lg" className="mt-3 w-full" onClick={() => onStart({ kind: "srs" })}>
            {left === 0 ? "Trotzdem weiterlernen" : doneToday > 0 ? "Weiterlernen" : "Lernen starten"} 🚀
          </Button>
          {todayPlan && (
            <div className="mt-4 rounded-2xl bg-white/5 p-3">
              <div className="text-xs font-extrabold uppercase tracking-wider text-isar-light">Plan für heute</div>
              <div className="mt-0.5 font-display text-lg font-extrabold">{todayPlan.title}</div>
              <ul className="mt-1 space-y-0.5 text-sm font-bold text-white/80">
                {todayPlan.tasks.map((t) => (
                  <li key={t}>• {t}</li>
                ))}
              </ul>
              {todayPlan.cram && (
                <Button variant="white" size="sm" className="mt-3" onClick={() => startCram(todayPlan.cram!, CRAM_TITLE[todayPlan.cram!])}>
                  {CRAM_TITLE[todayPlan.cram]} starten
                </Button>
              )}
            </div>
          )}
        </motion.section>

        {/* Statistik */}
        <section className="grid grid-cols-3 gap-3">
          {[
            { emoji: "🔥", value: streak, label: streak === 1 ? "Tag Serie" : "Tage Serie" },
            { emoji: "🧠", value: `${readiness} %`, label: "Prüfungsreife" },
            { emoji: "📚", value: `${introduced}/${CARDS.length}`, label: "gesehen" },
          ].map((s) => (
            <div key={s.label} className="cl-glass p-3 text-center">
              <div className="text-2xl">{s.emoji}</div>
              <div className="font-display text-2xl font-extrabold leading-tight">{s.value}</div>
              <div className="text-xs font-bold text-white/60">{s.label}</div>
            </div>
          ))}
        </section>

        {/* Lernplan */}
        <section className="cl-glass p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl font-extrabold">📅 Lernplan</h2>
            <div className="flex items-center gap-4">
              <button onClick={() => setPlanOpen(true)} className="text-sm font-bold text-isar-light underline">
                anpassen
              </button>
              <button onClick={() => setShowAllPlan((v) => !v)} className="text-sm font-bold text-isar-light underline">
                {showAllPlan ? "weniger" : "ganzer Plan"}
              </button>
            </div>
          </div>
          {peekToggle}
          <ol className="mt-3 space-y-2">
            {visiblePlan.map((p) => {
              const isToday = p.day === today;
              const past = p.day < today;
              const ok = p.newCards > 0 ? introducedBy(p.day) >= plannedNewUntil(p.day) : past && !!daily[p.day]?.reviews;
              const d = new Date(parseDay(p.day));
              const sel = p.day === selDay;
              const unseen = p.newCards > 0 ? unseenIn(states, p).length : 0;
              return (
                <li key={p.day} className={`rounded-2xl ${isToday ? "bg-brezn text-night" : p.exam ? "bg-hit/20" : "bg-white/5"} ${past && !isToday ? "opacity-60" : ""} ${sel ? "ring-2 ring-isar-light" : ""}`}>
                  <button type="button" onClick={() => setSelDay(p.day)} aria-pressed={sel} className="flex w-full items-start gap-3 rounded-2xl p-3 text-left">
                    <div className="w-11 shrink-0 text-center leading-tight">
                      <div className="text-xs font-extrabold uppercase opacity-70">{WEEKDAY.format(d)}</div>
                      <div className="font-display text-lg font-extrabold">{DATE.format(d)}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-display font-extrabold leading-snug">{p.title}</div>
                      <div className={`text-xs font-bold ${isToday ? "text-night/70" : "text-white/60"}`}>{p.tasks.join(" · ")}</div>
                    </div>
                    <div className="shrink-0 text-xl">{ok ? "✅" : isToday ? "👉" : p.exam ? "🎓" : ""}</div>
                  </button>
                  {sel && (p.newCards > 0 || p.cram) && (
                    <div className="flex flex-wrap gap-2 px-3 pb-3">
                      {p.newCards > 0 && (
                        <Button variant={isToday ? "blue" : "white"} size="sm" onClick={() => startPlanDay(p)}>
                          {peek ? `Tag ${planNo(p)} ansehen` : unseen > 0 ? `Mit Tag ${planNo(p)} starten · ${unseen} neu` : `Tag ${planNo(p)} wiederholen`}
                        </Button>
                      )}
                      {p.cram && (
                        <Button variant={isToday ? "blue" : "white"} size="sm" onClick={() => startCram(p.cram!, CRAM_TITLE[p.cram!])}>
                          {CRAM_TITLE[p.cram]} starten
                        </Button>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        <QuizSetup stats={quiz} onStart={onQuiz} />
        <ExamTile uid={uid} classic={true} onStart={onExam} />

        <Progress states={states} quiz={quiz} daily={daily} today={today} onCram={startIds} classic />

        {/* Extra-Runden */}
        <section className="cl-glass p-5">
          <h2 className="font-display text-2xl font-extrabold">⚡ Extra-Runden</h2>
          <p className="text-sm font-bold text-white/60">Ändern deinen Plan nicht – einfach zusätzlich üben.</p>
          {peekToggle}
          <div className="mt-3 flex flex-wrap gap-2">
            {(Object.keys(CRAM_TITLE) as CramKind[]).map((k) => {
              const n = cramIds(k, states).length;
              return (
                <Button key={k} variant="ghost" size="sm" disabled={!n} onClick={() => startCram(k, CRAM_TITLE[k])}>
                  {CRAM_TITLE[k]} <span className="opacity-60">{n}</span>
                </Button>
              );
            })}
          </div>
          <div className="mt-4 space-y-2">
            {DECKS.map((d) => {
              const ids = CARDS.filter((x) => x.deck === d.id);
              const ok = ids.filter((x) => isSolid(states[x.id])).length;
              const seen = ids.filter((x) => states[x.id] && states[x.id].phase !== "new").length;
              const unseen = ids.filter((x) => !states[x.id]?.deleted && (!states[x.id] || states[x.id].phase === "new")).length;
              const due = dueInfo(states, ids.map((x) => x.id), now);
              const hint = [unseen > 0 && `${unseen} neu`, due.due > 0 && `${due.due} fällig`].filter(Boolean).join(" · ") || (due.nextAt ? `nächste Wiederholung: ${dueLabel(due.nextAt, now)}` : "");
              return (
                <button
                  key={d.id}
                  onClick={() => startDeck(d)}
                  className="block w-full rounded-2xl bg-white/5 px-3 py-2 text-left transition hover:bg-white/10 active:scale-[0.98]"
                >
                  <div className="flex justify-between gap-2 text-sm font-bold">
                    <span className="truncate">{deckLabel(d)}</span>
                    <span className="shrink-0 text-white/60">
                      {ok}/{ids.length}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div className="h-full bg-isar/60" style={{ width: `${(seen / ids.length) * 100}%` }}>
                      <div className="h-full bg-wiesn" style={{ width: seen ? `${(ok / seen) * 100}%` : 0 }} />
                    </div>
                  </div>
                  {hint && <div className="mt-1 text-xs font-bold text-white/50">{hint}</div>}
                </button>
              );
            })}
          </div>
        </section>

        <Leaderboard uid={uid} refreshKey={doneToday} classic />
        <Radar quiz={quiz} classic onQuiz={onQuiz} />

        {/* Einstellungen */}
        <section className="cl-glass p-5">
          <h2 className="font-display text-2xl font-extrabold">⚙️ Einstellungen</h2>
          <button
            onClick={() => {
              updateSoundSettings({ muted: !sound.muted });
              if (sound.muted) play("click");
            }}
            role="switch"
            aria-checked={!sound.muted}
            className={`mt-3 flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[0.98] ${sound.muted ? "border-white/10 bg-white/5 hover:bg-white/10" : "border-brezn bg-brezn/15"}`}
          >
            <span className="text-2xl">{sound.muted ? "🔇" : "🔊"}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-lg font-extrabold leading-tight">Ton</span>
              <span className="block text-xs font-bold text-white/60">
                {sound.muted ? "Stumm. Die App macht keine Geräusche." : "An. Klicks, Treffer und Ergebnisse sind zu hören."}
              </span>
            </span>
            <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${sound.muted ? "bg-white/20" : "bg-wiesn"}`}>
              <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${sound.muted ? "left-0.5" : "left-[22px]"}`} />
            </span>
          </button>
          <DesignSwitch />
        </section>
      </div>
      {planOpen && <PlanSheet classic config={planConfig} regDay={regDay} onSave={onPlanConfig} onClose={() => setPlanOpen(false)} />}
    </main>
  );
}
