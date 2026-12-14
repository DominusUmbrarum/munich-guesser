"use client";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { isWeak } from "@/lib/tags";
import { CARDS, DECKS, PLAN, cardsOfDay, deckLabel, plannedNewUntil, type CramKind, type Deck, type PlanConfig } from "@/lib/plan";
import { counts, dueInfo, dueLabel, unseenIn } from "@/lib/queue";
import { EXAM_DAY, dayKey, daysUntilExam, isSolid, parseDay, type CardState } from "@/lib/srs";
import type { Daily, SyncStatus } from "@/lib/store";
import { Atmosphere } from "./Atmosphere";
import { Logo } from "./Login";
import { Leaderboard } from "./Leaderboard";
import { PlanSheet } from "./PlanSheet";
import { Progress } from "./Progress";
import { QuizSetup } from "./QuizSetup";
import type { QStat, QuizConfig } from "@/lib/questions";
import { FLAG_CAT, FLAG_HEX, flagGroups, type Flag } from "@/lib/flags";
import type { Session } from "./Study";
import { getSoundSettings, play, subscribeSound, updateSoundSettings } from "@/lib/sound";
import { DesignControls, ThemeButton } from "./DesignControls";
import { ExamTile } from "./ExamTile";
import { Radar } from "./Radar";
import { Button, DayPill, DotNumber, LensButton, Ruler, Switch } from "./ui";

const SERVER_SOUND = { volume: 0.7, muted: false };

const WEEKDAY = new Intl.DateTimeFormat("de-DE", { weekday: "long" });
const WEEKDAY_LETTER = new Intl.DateTimeFormat("de-DE", { weekday: "narrow" });
const DATE = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "numeric" });
const DAY_MS = 86_400_000;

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

const CRAM_TITLE: Record<CramKind, string> = { exam: "Klausur-Fokus", weak: "Schwache Karten", all: "Alles einmal" };

export function Home({
  uid,
  username,
  isAdmin,
  states,
  daily,
  status,
  extra,
  quiz,
  flags = {},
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
  flags?: Record<string, Flag>;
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
  const introduced = CARDS.filter((x) => states[x.id] && states[x.id].phase !== "new" && !states[x.id].deleted).length;
  const readiness = Math.round((solid / CARDS.length) * 100);
  const [pep, setPep] = useState(PEP[0]);
  useEffect(() => setPep(PEP[Math.floor(Math.random() * PEP.length)]), []);
  const sound = useSyncExternalStore(subscribeSound, getSoundSettings, () => SERVER_SOUND);
  const [planOpen, setPlanOpen] = useState(false);
  const [selDay, setSelDay] = useState(() => (PLAN.find((p) => p.day >= today) ?? PLAN[PLAN.length - 1]).day);

  // Eingeführte Karten je Tag (für die Plan-Häkchen)
  const introducedBy = useMemo(() => {
    const firsts = CARDS.map((x) => states[x.id]?.first).filter((f): f is number => f != null).map((f) => dayKey(f));
    return (day: string) => firsts.filter((f) => f <= day).length;
  }, [states]);

  const behind = Math.max(0, plannedNewUntil(dayKey(now - DAY_MS)) - introducedBy(dayKey(now - DAY_MS)));

  // Vorschau-Modus: Karten nur ansehen, ohne Bewertung (nichts wird gespeichert, zählt nicht fürs Leaderboard)
  const [peek, setPeek] = useState(false);
  const startIds = (title: string, ids: string[]) => {
    const live = ids.filter((id) => !states[id]?.deleted);
    if (live.length) onStart(peek ? { kind: "cram", title: `Vorschau · ${title}`, ids: live, preview: true } : { kind: "cram", title, ids: live });
  };
  // Markierte Karten als eigene Extra-Runden, je Grund und Farbe
  const flagged = useMemo(() => flagGroups(flags, "c", (id) => !!states[id]?.deleted || !CARDS.some((c) => c.id === id)), [flags, states]);
  const startCram = (kind: CramKind | `deck:${string}`, title: string) => startIds(title, cramIds(kind, states));

  // Wochen-Set: normales Anki-Lernen nur mit den Karten dieses Stapels (Intervalle, Wiederholung, Lernstand). Ist nichts offen, bleibt eine Extra-Runde ohne Wertung.
  const startDeck = (d: Deck) => {
    const ids = CARDS.filter((x) => x.deck === d.id).map((x) => x.id);
    const open = ids.some((id) => !states[id]?.deleted && (!states[id] || states[id].phase === "new")) || dueInfo(states, ids, now).due > 0;
    if (open && !peek) onStart({ kind: "srs", deck: d.id, title: deckLabel(d) });
    else startIds(peek ? deckLabel(d) : `${deckLabel(d)} · Extra-Runde`, ids);
  };

  const syncDot = { loading: "bg-fg/40", synced: "bg-sage", pending: "bg-marker", offline: "bg-rose" }[status];
  const syncText = { loading: "lädt…", synced: "gespeichert", pending: "speichert…", offline: "offline, wird später gespeichert" }[status];

  // Skala bis zur Klausur: ein Tag = vier Striche
  const span = Math.max(1, Math.round((parseDay(EXAM_DAY) - parseDay(PLAN[0].day)) / DAY_MS));
  const elapsed = Math.max(0, Math.min(span, span - days));
  const last7 = Array.from({ length: 7 }, (_, i) => !!daily[dayKey(now - (6 - i) * DAY_MS)]?.reviews);

  const planDay = PLAN.find((p) => p.day === selDay) ?? PLAN[0];
  const planDate = new Date(parseDay(planDay.day));
  const planPast = planDay.day < today;
  const planOk = planDay.newCards > 0 ? introducedBy(planDay.day) >= plannedNewUntil(planDay.day) : planPast && !!daily[planDay.day]?.reviews;
  const todayNo = PLAN.filter((p) => p.newCards > 0).findIndex((p) => p.day === today) + 1;
  const planNo = PLAN.filter((p) => p.newCards > 0).findIndex((p) => p.day === planDay.day) + 1;
  const planSeen = planDay.newCards > 0 ? CARDS.slice(planDay.from, planDay.to).filter((x) => states[x.id] && states[x.id].phase !== "new").length : 0;

  // Start bei einem anderen Plan-Tag: dessen noch ungesehene Karten lernen (sind alle gesehen: wiederholen)
  const planUnseen = planDay.newCards > 0 ? unseenIn(states, planDay).length : 0;
  const startPlanDay = () => {
    const title = `Tag ${planNo} · ${planDay.title}`;
    if (planUnseen > 0 && !peek) onStart({ kind: "srs", day: planDay.day, title });
    else startIds(title, cardsOfDay(planDay.day).map((x) => x.id));
  };

  const peekToggle = (
    <div className="mt-4 flex items-center gap-3 rounded-2xl bg-fg/[0.06] px-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">Vorschau-Modus</div>
        <div className="text-xs text-ink/55">Karten nur ansehen: ohne Bewertung, ohne Timer, zählt nicht fürs Leaderboard.</div>
      </div>
      <Switch checked={peek} onChange={setPeek} label="Vorschau-Modus" />
    </div>
  );

  const todayTotal = doneToday + left;
  const todayPos = todayTotal ? doneToday / todayTotal : 1;
  const todayDate = new Date(now);

  return (
    <main className="mx-auto w-full min-w-0 max-w-[1360px] px-4 pb-14 pt-[max(env(safe-area-inset-top),0.75rem)] sm:px-6 lg:px-8">
      <Atmosphere />
      <header className="flex h-14 items-center justify-between gap-3">
        <Logo small />
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span className="mr-1 hidden items-center gap-2 text-xs text-ink/55 md:flex">
            <span className={`h-1.5 w-1.5 rounded-full ${syncDot}`} /> {syncText}
          </span>
          <span className={`h-2 w-2 rounded-full md:hidden ${syncDot}`} title={syncText} />
          <ThemeButton />
          {isAdmin && (
            <a href="/fortschritt" className="inline-flex h-10 items-center whitespace-nowrap rounded-full bg-ink px-3.5 text-sm font-medium text-void transition hover:bg-ink/90 active:scale-95">
              <span className="sm:hidden">Nutzer</span>
              <span className="hidden sm:inline">Alle Nutzer</span>
            </a>
          )}
          <LensButton onClick={onSignOut} className="whitespace-nowrap !px-3.5">
            <span className="hidden max-w-[10rem] truncate sm:inline">{username}</span>
            <span className="text-ink/60">abmelden</span>
          </LensButton>
        </div>
      </header>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:gap-5 [&>*]:min-w-0">
        {/* Heute: die Hauptkachel */}
        <section className="tile aura-sage flex flex-col p-6 sm:p-8 lg:col-span-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-2xl font-light tracking-tight">{left === 0 ? "Für heute geschafft" : doneToday > 0 ? "Heute noch offen" : "Heute dran"}</h2>
              <p className="mt-0.5 text-sm text-ink/70">
                {WEEKDAY.format(todayDate)}, {DATE.format(todayDate)}
                {todayNo > 0 && <span className="text-ink/45"> · Tag {todayNo}</span>}
              </p>
            </div>
            {doneToday > 0 && <span className="rounded-full bg-shade/30 px-3.5 py-1.5 text-sm tabular-nums backdrop-blur">{doneToday} gelernt</span>}
          </div>

          <div className="mt-8 flex flex-col gap-7 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <DotNumber text={left === 0 ? "✓" : left} pitch={left > 99 ? 10 : 13} />
              <p className="mt-3 text-sm text-ink/80">{left === 0 ? "Alles erledigt" : left === 1 ? "Karte übrig" : "Karten übrig"}</p>
            </div>
            <ul className="grid grid-cols-3 gap-x-5 gap-y-2.5 text-sm sm:grid-cols-1" aria-label="Aufteilung">
              {[
                { n: c.newLeft, label: "neu", dot: "bg-cobalt" },
                { n: c.learn, label: "lernen", dot: "bg-rose" },
                { n: c.review, label: "fällig", dot: "bg-sage" },
              ].map((x) => (
                <li key={x.label} className="flex items-center gap-2.5">
                  <span className={`h-2 w-2 rounded-full ${x.dot}`} />
                  <span className="w-7 text-lg font-light tabular-nums leading-none">{x.n}</span>
                  <span className="text-ink/75">{x.label}</span>
                </li>
              ))}
            </ul>
          </div>

          {todayTotal > 0 && (
            <div className="mt-7">
              <Ruler count={61} every={6} pos={todayPos} height="h-6" />
              <div className="mt-1.5 flex justify-between text-xs tabular-nums text-ink/65">
                <span>{doneToday === 0 ? "Noch nichts heute" : `${doneToday} geschafft`}</span>
                <span>{left} offen</span>
              </div>
            </div>
          )}

          <p className="mt-5 text-sm text-ink/80">
            {behind > 0 ? (
              <span className="inline-block rounded-2xl bg-shade/30 px-4 py-2.5 text-marker-ink backdrop-blur">
                {behind} Karten von gestern sind noch offen. Kein Stress, die sind heute einfach mit dabei.
              </span>
            ) : left === 0 ? (
              "Lust auf mehr? Unten gibt es Extra-Runden."
            ) : (
              pep
            )}
          </p>

          <div className="mt-auto pt-7">
            <Button size="lg" className="w-full justify-between" trailing onClick={() => onStart({ kind: "srs" })}>
              {left === 0 ? "Trotzdem weiterlernen" : doneToday > 0 ? "Weiterlernen" : "Lernen starten"}
            </Button>
          </div>
        </section>

        {/* Klausur + Kennzahlen */}
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-5 lg:gap-5">
          <section className="tile aura-rose p-5 sm:p-6">
            {days > 0 ? (
              <>
                <div className="flex items-center gap-5">
                  <DotNumber text={days} pitch={days > 9 ? 7 : 9} />
                  <div className="min-w-0">
                    <p className="text-xl font-light leading-tight tracking-tight">{days === 1 ? "Tag" : "Tage"} bis zur Klausur</p>
                    <p className="mt-0.5 text-sm text-ink/75">{WEEKDAY.format(new Date(parseDay(EXAM_DAY)))}, {DATE.format(new Date(parseDay(EXAM_DAY)))}</p>
                  </div>
                </div>
                <Ruler className="mt-5" count={span * 4 + 1} every={4} marker={elapsed * 4} lit={elapsed * 4} />
                <div className="mt-1 flex justify-between text-xs tabular-nums text-ink/65">
                  <span>{DATE.format(new Date(parseDay(PLAN[0].day)))}</span>
                  <span>{DATE.format(new Date(parseDay(EXAM_DAY)))}</span>
                </div>
                <p className="mt-3 text-sm text-ink/85">{countdownLine(days)}</p>
              </>
            ) : days === 0 ? (
              <div className="flex items-center gap-5">
                <DotNumber text="0" pitch={9} />
                <div>
                  <p className="text-xl font-light tracking-tight">Heute ist Klausur</p>
                  <p className="mt-0.5 text-sm text-ink/80">
                    Du hast {solid} von {CARDS.length} Karten drauf. Atmen, lesen, abliefern.
                  </p>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-5">
                <DotNumber text="✓" pitch={9} />
                <div>
                  <p className="text-xl font-light tracking-tight">Klausur geschafft</p>
                  <p className="mt-0.5 text-sm text-ink/80">Die Karten bleiben hier, falls du sie nochmal brauchst.</p>
                </div>
              </div>
            )}
          </section>

          <section className="glass grid grid-cols-3 divide-x divide-fg/10 py-5">
            <div className="flex flex-col justify-between gap-4 px-4 sm:px-5">
              <span className="text-sm text-ink/60">Serie</span>
              <div>
                <div className="mb-2.5 flex gap-1" aria-hidden title="letzte 7 Tage">
                  {last7.map((on, i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${on ? "bg-ember" : "bg-fg/15"}`} />
                  ))}
                </div>
                <div className="text-3xl font-light leading-none tracking-tight tabular-nums">{streak}</div>
                <div className="mt-1 text-sm text-ink/60">{streak === 1 ? "Tag" : "Tage"}</div>
              </div>
            </div>
            <div className="flex flex-col justify-between gap-4 px-4 sm:px-5">
              <span className="text-sm text-ink/60">Prüfungsreife</span>
              <div>
                <Ruler className="mb-2.5" height="h-1.5" count={20} every={5} lit={Math.round(readiness / 5)} />
                <div className="text-3xl font-light leading-none tracking-tight tabular-nums">
                  {readiness}
                  <span className="text-lg text-ink/60"> %</span>
                </div>
                <div className="mt-1 text-sm text-ink/60">sicher gewusst</div>
              </div>
            </div>
            <div className="flex flex-col justify-between gap-4 px-4 sm:px-5">
              <span className="text-sm text-ink/60">Gesehen</span>
              <div>
                <div className="mb-2.5 h-1.5 overflow-hidden rounded-full bg-fg/15" aria-hidden>
                  <div className="h-full rounded-full bg-cobalt" style={{ width: `${(introduced / CARDS.length) * 100}%` }} />
                </div>
                <div className="text-3xl font-light leading-none tracking-tight tabular-nums">{introduced}</div>
                <div className="mt-1 text-sm text-ink/60">von {CARDS.length}</div>
              </div>
            </div>
          </section>

          {/* Lernmodus */}
          <section className="glass flex flex-1 flex-col justify-center gap-4 p-5 sm:px-6">
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-base">Antworten eintippen</div>
                <div className="text-sm leading-snug text-ink/60">Du schreibst, die KI prüft in eigenen Worten.</div>
              </div>
              <Switch checked={typed} onChange={onTyped} label="Antworten eintippen" />
            </div>
            {typed && (
              <>
                <div className="h-px bg-fg/10" />
                <div className="flex items-center gap-4">
                  <div className="min-w-0 flex-1">
                    <div className="text-base">KI bewertet für mich</div>
                    <div className="text-sm leading-snug text-ink/60">{autoRate ? "Die KI wählt die Ecke und übernimmt sie." : "Die KI gibt Feedback, die Ecke wählst du selbst."}</div>
                  </div>
                  <Switch checked={autoRate} onChange={onAutoRate} label="KI bewertet für mich" />
                </div>
              </>
            )}
          </section>
        </div>

        <Progress states={states} quiz={quiz} daily={daily} today={today} onCram={startIds} className="lg:col-span-12" />

        {/* Lernplan */}
        <section className="glass flex flex-col p-5 sm:p-6 lg:col-span-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-xl font-light">Lernplan</h2>
            <span className="flex items-center gap-3 text-sm text-ink/55">
              {DATE.format(new Date(parseDay(PLAN[0].day)))} bis {DATE.format(new Date(parseDay(EXAM_DAY)))}
              <button onClick={() => setPlanOpen(true)} className="lens rounded-full px-3 py-1 text-xs text-ink transition hover:bg-fg/10 active:scale-95">
                Anpassen
              </button>
            </span>
          </div>
          <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10" role="group" aria-label="Tag wählen">
            {PLAN.map((p) => (
              <DayPill
                key={p.day}
                color={p.color}
                label={WEEKDAY_LETTER.format(new Date(parseDay(p.day)))}
                title={`${WEEKDAY.format(new Date(parseDay(p.day)))}, ${DATE.format(new Date(parseDay(p.day)))}`}
                selected={p.day === selDay}
                done={p.newCards > 0 ? introducedBy(p.day) >= plannedNewUntil(p.day) : p.day < today && !!daily[p.day]?.reviews}
                onClick={() => setSelDay(p.day)}
              />
            ))}
          </div>
          <div className="mt-6 flex flex-1 flex-col">
            <div className="flex items-center justify-between text-sm text-ink/60">
              <span className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: planDay.color }} />
                {WEEKDAY.format(planDate)}, {DATE.format(planDate)}
                {planNo > 0 && <span className="text-ink/40">· Tag {planNo}</span>}
              </span>
              <span>{planDay.day === today ? "heute" : planOk ? "erledigt" : planPast ? "vorbei" : ""}</span>
            </div>
            <h3 className="mt-1.5 text-2xl font-light leading-tight tracking-tight">{planDay.title}</h3>
            <ul className="mt-4 space-y-2 text-[15px] text-ink/80">
              {planDay.tasks.map((t) => (
                <li key={t} className="flex gap-3">
                  <span className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: planDay.color }} />
                  <span>{t}</span>
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-5">
              {planDay.newCards > 0 && (
                <div className="mb-4">
                  <div className="h-1.5 overflow-hidden rounded-full bg-fg/10">
                    <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${(planSeen / planDay.newCards) * 100}%`, background: planDay.color }} />
                  </div>
                  <div className="mt-1.5 text-xs tabular-nums text-ink/60">
                    {planSeen} von {planDay.newCards} Karten dieses Tages gesehen
                  </div>
                </div>
              )}
              {peekToggle}
              <div className="mt-3 flex flex-wrap gap-2">
                {planDay.newCards > 0 && (
                  <Button variant="white" size="sm" trailing onClick={startPlanDay}>
                    {peek ? `Tag ${planNo} ansehen` : planUnseen > 0 ? `Mit Tag ${planNo} starten · ${planUnseen} neu` : `Tag ${planNo} wiederholen`}
                  </Button>
                )}
                {planDay.cram && (
                  <Button variant="white" size="sm" trailing onClick={() => startCram(planDay.cram!, CRAM_TITLE[planDay.cram!])}>
                    {CRAM_TITLE[planDay.cram]} starten
                  </Button>
                )}
              </div>
            </div>
          </div>
        </section>

        <QuizSetup stats={quiz} onStart={onQuiz} />
        <ExamTile uid={uid} onStart={onExam} />

        {/* Extra-Runden */}
        <section className="glass p-5 sm:p-6 lg:col-span-7">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="text-xl font-light">Extra-Runden</h2>
            <p className="text-sm text-ink/55">Ändern deinen Plan nicht, du übst zusätzlich.</p>
          </div>
          {peekToggle}
          <div className="mt-4 flex flex-wrap gap-2">
            {(Object.keys(CRAM_TITLE) as CramKind[]).map((k) => {
              const n = cramIds(k, states).length;
              return (
                <Button key={k} variant="ghost" size="sm" disabled={!n} trailing={<span className="text-xs tabular-nums">{n}</span>} onClick={() => startCram(k, CRAM_TITLE[k])}>
                  {CRAM_TITLE[k]}
                </Button>
              );
            })}
          </div>
          {flagged.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2" aria-label="Markierte Karten">
              {flagged.map((g) => {
                const hex = FLAG_HEX[g.color];
                const title = `Markiert: ${FLAG_CAT[g.cat].label}`;
                return (
                  <Button
                    key={`${g.cat}|${g.color}`}
                    variant="ghost"
                    size="sm"
                    title={FLAG_CAT[g.cat].hint}
                    trailing={<span className="text-xs tabular-nums">{g.ids.length}</span>}
                    onClick={() => startIds(title, g.ids)}
                  >
                    <span className="mr-2 inline-block h-2 w-2 rounded-full align-middle" style={{ background: hex, boxShadow: `0 0 6px ${hex}` }} />
                    {FLAG_CAT[g.cat].label}
                  </Button>
                );
              })}
            </div>
          )}
          <div className="mt-5 grid grid-cols-1 gap-x-6 sm:grid-cols-2 [&>*]:min-w-0">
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
                  className="block w-full rounded-2xl px-3 py-2.5 text-left transition hover:bg-fg/[0.07] active:scale-[0.99]"
                >
                  <div className="flex justify-between gap-3 text-sm">
                    <span className="truncate">{deckLabel(d)}</span>
                    <span className="shrink-0 tabular-nums text-ink/55">
                      {ok}/{ids.length}
                    </span>
                  </div>
                  <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-fg/10">
                    <div className="h-full rounded-full bg-ink/35" style={{ width: `${(seen / ids.length) * 100}%` }}>
                      <div className="h-full rounded-full bg-sage" style={{ width: seen ? `${(ok / seen) * 100}%` : 0 }} />
                    </div>
                  </div>
                  {hint && <div className="mt-1.5 text-xs tabular-nums text-ink/50">{hint}</div>}
                </button>
              );
            })}
          </div>
        </section>

        <Leaderboard uid={uid} refreshKey={doneToday} className="lg:col-span-5" />
        <Radar quiz={quiz} onQuiz={onQuiz} className="lg:col-span-7" />

        {/* Einstellungen */}
        <section className="glass p-5 sm:p-6 lg:col-span-12">
          <h2 className="text-xl font-light">Einstellungen</h2>
          <div className="mt-4 space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-10 lg:space-y-0">
            <div className="flex items-center gap-4">
              <div className="min-w-0 flex-1">
                <div className="text-base">Ton</div>
                <div className="text-sm leading-snug text-ink/55">{sound.muted ? "Stumm." : "Klicks, Treffer und Ergebnisse sind zu hören."}</div>
              </div>
              <Switch
                checked={!sound.muted}
                label="Ton"
                onChange={() => {
                  updateSoundSettings({ muted: !sound.muted });
                  if (sound.muted) play("click");
                }}
              />
            </div>
            <div className="h-px bg-fg/10 lg:hidden" />
            <DesignControls />
          </div>
        </section>
      </motion.div>
      {planOpen && <PlanSheet config={planConfig} regDay={regDay} onSave={onPlanConfig} onClose={() => setPlanOpen(false)} />}
    </main>
  );
}
