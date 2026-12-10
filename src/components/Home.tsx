"use client";
import { motion } from "framer-motion";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { CARDS, DECKS, PLAN, deckLabel, plannedNewUntil, type CramKind } from "@/lib/plan";
import { counts } from "@/lib/queue";
import { EXAM_DAY, dayKey, daysUntilExam, isSolid, parseDay, type CardState } from "@/lib/srs";
import type { Daily, SyncStatus } from "@/lib/store";
import { Atmosphere } from "./Atmosphere";
import { Logo } from "./Login";
import { QuizSetup } from "./QuizSetup";
import type { QStat, QuizConfig } from "@/lib/questions";
import type { Session } from "./Study";
import { getSoundSettings, play, subscribeSound, updateSoundSettings } from "@/lib/sound";
import { Button, DayPill, DotNumber, Ruler, Switch } from "./ui";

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
      .filter((c) => {
        const s = states[c.id];
        return s.lapses > 0 || s.ease < 2.5 || s.phase === "learn" || s.phase === "relearn";
      })
      .map((c) => c.id);
  }
  const deck = kind.slice(5);
  return CARDS.filter((c) => c.deck === deck).map((c) => c.id);
}

const CRAM_TITLE: Record<CramKind, string> = { exam: "Klausur-Fokus", weak: "Schwache Karten", all: "Alles einmal" };

export function Home({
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
  onSignOut,
}: {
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
  onStart: (s: Session) => void;
  onSignOut: () => void;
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
  const [pep, setPep] = useState(PEP[0]);
  useEffect(() => setPep(PEP[Math.floor(Math.random() * PEP.length)]), []);
  const sound = useSyncExternalStore(subscribeSound, getSoundSettings, () => SERVER_SOUND);
  const [selDay, setSelDay] = useState(() => (PLAN.find((p) => p.day >= today) ?? PLAN[PLAN.length - 1]).day);

  // Eingeführte Karten je Tag (für die Plan-Häkchen)
  const introducedBy = useMemo(() => {
    const firsts = CARDS.map((x) => states[x.id]?.first).filter((f): f is number => f != null).map((f) => dayKey(f));
    return (day: string) => firsts.filter((f) => f <= day).length;
  }, [states]);

  const behind = Math.max(0, plannedNewUntil(dayKey(now - DAY_MS)) - introducedBy(dayKey(now - DAY_MS)));

  const startCram = (kind: CramKind | `deck:${string}`, title: string) => {
    const ids = cramIds(kind, states);
    if (ids.length) onStart({ kind: "cram", title, ids });
  };

  const syncDot = { loading: "bg-white/40", synced: "bg-sage", pending: "bg-marker", offline: "bg-rose" }[status];
  const syncText = { loading: "lädt…", synced: "gespeichert", pending: "speichert…", offline: "offline, wird später gespeichert" }[status];

  // Skala bis zur Klausur: ein Tag = vier Striche
  const span = Math.max(1, Math.round((parseDay(EXAM_DAY) - parseDay(PLAN[0].day)) / DAY_MS));
  const elapsed = Math.max(0, Math.min(span, span - days));
  const last7 = Array.from({ length: 7 }, (_, i) => !!daily[dayKey(now - (6 - i) * DAY_MS)]?.reviews);

  const planDay = PLAN.find((p) => p.day === selDay) ?? PLAN[0];
  const planDate = new Date(parseDay(planDay.day));
  const planPast = planDay.day < today;
  const planOk = planDay.newCards > 0 ? introducedBy(planDay.day) >= plannedNewUntil(planDay.day) : planPast && !!daily[planDay.day]?.reviews;

  return (
    <main className="mx-auto flex min-h-dvh w-full min-w-0 max-w-5xl flex-col gap-4 p-4 pb-14 pt-[max(env(safe-area-inset-top),1rem)] sm:gap-5 sm:p-6">
      <Atmosphere />
      <header className="flex items-center justify-between gap-3 py-1">
        <Logo small />
        <div className="flex items-center gap-2">
          <span className="hidden items-center gap-2 pr-1 text-xs text-ink/55 sm:flex">
            <span className={`h-1.5 w-1.5 rounded-full ${syncDot}`} /> {syncText}
          </span>
          <span className={`h-2 w-2 rounded-full sm:hidden ${syncDot}`} title={syncText} />
          {isAdmin && (
            <a href="/fortschritt" className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-void transition hover:bg-white active:scale-95">
              Alle Nutzer
            </a>
          )}
          <button onClick={onSignOut} className="rounded-full bg-white/[0.08] px-4 py-2 text-sm text-ink/90 transition hover:bg-white/[0.14] active:scale-95">
            {username} abmelden
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-[1.1fr_1fr]">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          {/* Countdown */}
          <motion.section initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, ease: [0.2, 0.8, 0.2, 1] }} className="tile aura-lilac px-6 pb-6 pt-7 text-center sm:px-8">
            <p className="text-sm text-ink/80">Klausur am Mittwoch, 16.12.</p>
            {days > 0 ? (
              <>
                <div className="mt-7 flex justify-center">
                  <DotNumber text={days} pitch={days > 9 ? 12 : 16} />
                </div>
                <p className="mt-4 text-xl font-light tracking-tight">{days === 1 ? "Tag" : "Tage"} bis zur Klausur</p>
                <Ruler className="mx-auto mt-6 max-w-sm" count={span * 4 + 1} every={4} marker={elapsed * 4} lit={elapsed * 4} />
                <div className="mx-auto mt-1 flex max-w-sm justify-between text-xs text-ink/60">
                  <span>{DATE.format(new Date(parseDay(PLAN[0].day)))}</span>
                  <span>{DATE.format(new Date(parseDay(EXAM_DAY)))}</span>
                </div>
                <p className="mx-auto mt-5 max-w-xs text-sm leading-relaxed text-ink/80">{countdownLine(days)}</p>
              </>
            ) : days === 0 ? (
              <>
                <div className="mt-7 flex justify-center">
                  <DotNumber text="0" pitch={16} />
                </div>
                <p className="mt-4 text-xl font-light tracking-tight">Heute ist Klausur</p>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink/80">
                  Du hast {solid} von {CARDS.length} Karten drauf. Atmen, lesen, abliefern.
                </p>
              </>
            ) : (
              <>
                <div className="mt-7 flex justify-center">
                  <DotNumber text="✓" pitch={16} />
                </div>
                <p className="mt-4 text-xl font-light tracking-tight">Klausur geschafft</p>
                <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink/80">Die Karten bleiben hier, falls du sie nochmal brauchst.</p>
              </>
            )}
          </motion.section>

          {/* Heute */}
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08, duration: 0.7, ease: [0.2, 0.8, 0.2, 1] }} className="tile aura-sage px-6 pb-6 pt-6 sm:px-8">
            <h2 className="text-lg font-light">{left === 0 ? "Für heute geschafft" : doneToday > 0 ? "Heute noch offen" : "Heute dran"}</h2>
            <div className="mt-8 flex flex-col items-center">
              <DotNumber text={left === 0 ? "✓" : left} pitch={left > 99 ? 9 : 12} />
              <p className="mt-3 text-sm text-ink/85">{left === 0 ? "Alles erledigt" : left === 1 ? "Karte übrig" : "Karten übrig"}</p>
            </div>
            <div className="mt-8 flex flex-wrap justify-center gap-2 text-sm">
              {[
                { n: c.newLeft, label: "neu", dot: "bg-cobalt" },
                { n: c.learn, label: "lernen", dot: "bg-rose" },
                { n: c.review, label: "fällig", dot: "bg-sage" },
              ].map((x) => (
                <span key={x.label} className="inline-flex items-center gap-2 rounded-full bg-black/35 py-1.5 pl-3 pr-4 backdrop-blur">
                  <span className={`h-2 w-2 rounded-full ${x.dot}`} />
                  <span className="tabular-nums">{x.n}</span> {x.label}
                </span>
              ))}
            </div>
            <p className="mx-auto mt-4 max-w-xs text-center text-sm text-ink/70">{left === 0 ? "Lust auf mehr? Unten gibt es Extra-Runden." : pep}</p>
            {behind > 0 && (
              <p className="mt-4 rounded-2xl bg-black/35 px-4 py-2.5 text-sm text-marker backdrop-blur">
                {behind} Karten von gestern sind noch offen. Kein Stress, die sind heute einfach mit dabei.
              </p>
            )}
            <Button size="lg" className="mt-6 w-full justify-between" trailing onClick={() => onStart({ kind: "srs" })}>
              {left === 0 ? "Trotzdem weiterlernen" : doneToday > 0 ? "Weiterlernen" : "Lernen starten"}
            </Button>
          </motion.section>

          {/* Tippmodus */}
          <section className="glass divide-y divide-white/[0.07] p-2">
            <div className="flex items-center gap-4 p-3">
              <div className="min-w-0 flex-1">
                <div className="text-base font-medium">Antworten eintippen</div>
                <div className="text-sm leading-snug text-ink/55">Du schreibst, die KI prüft in eigenen Worten. Gilt für Lernen und Extra-Runden.</div>
              </div>
              <Switch checked={typed} onChange={onTyped} label="Antworten eintippen" />
            </div>
            {typed && (
              <div className="flex items-center gap-4 p-3">
                <div className="min-w-0 flex-1">
                  <div className="text-base font-medium">KI bewertet für mich</div>
                  <div className="text-sm leading-snug text-ink/55">
                    {autoRate ? "Die KI wählt die Ecke und übernimmt sie automatisch." : "Die KI prüft nur und gibt Feedback. Die Ecke wählst du selbst."}
                  </div>
                </div>
                <Switch checked={autoRate} onChange={onAutoRate} label="KI bewertet für mich" />
              </div>
            )}
          </section>

          {/* Statistik */}
          <section className="grid grid-cols-3 gap-3">
            <div className="tile aura-ember flex min-h-[9.5rem] flex-col justify-between p-4 sm:p-5">
              <span className="text-sm text-ink/80">Serie</span>
              <div>
                <div className="mb-3 flex gap-1" aria-hidden>
                  {last7.map((on, i) => (
                    <span key={i} className={`h-1.5 flex-1 rounded-full ${on ? "bg-ink" : "bg-ink/25"}`} />
                  ))}
                </div>
                <div className="text-4xl font-light leading-none tracking-tight tabular-nums">{streak}</div>
                <div className="mt-1 text-sm text-ink/80">{streak === 1 ? "Tag" : "Tage"}</div>
              </div>
            </div>
            <div className="tile aura-cobalt flex min-h-[9.5rem] flex-col justify-between p-4 sm:p-5">
              <span className="text-sm text-ink/80">Prüfungsreife</span>
              <div>
                <Ruler className="mb-2 !h-5" count={20} every={5} lit={Math.round(readiness / 5)} />
                <div className="text-4xl font-light leading-none tracking-tight tabular-nums">
                  {readiness}
                  <span className="text-xl text-ink/70"> %</span>
                </div>
              </div>
            </div>
            <div className="tile aura-rose flex min-h-[9.5rem] flex-col justify-between p-4 sm:p-5">
              <span className="text-sm text-ink/80">Gesehen</span>
              <div>
                <div className="text-4xl font-light leading-none tracking-tight tabular-nums">{introduced}</div>
                <div className="mt-1 text-sm text-ink/80">von {CARDS.length}</div>
              </div>
            </div>
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-4 sm:gap-5">
          {/* Lernplan */}
          <section className="glass p-5 sm:p-6">
            <h2 className="text-xl font-light">Lernplan</h2>
            <div className="mt-4 grid grid-cols-5 gap-2 sm:grid-cols-10 lg:grid-cols-5 xl:grid-cols-10" role="group" aria-label="Tag wählen">
              {PLAN.map((p) => (
                <DayPill
                  key={p.day}
                  label={WEEKDAY_LETTER.format(new Date(parseDay(p.day)))}
                  title={`${WEEKDAY.format(new Date(parseDay(p.day)))}, ${DATE.format(new Date(parseDay(p.day)))}`}
                  selected={p.day === selDay}
                  done={p.newCards > 0 ? introducedBy(p.day) >= plannedNewUntil(p.day) : p.day < today && !!daily[p.day]?.reviews}
                  onClick={() => setSelDay(p.day)}
                />
              ))}
            </div>
            <div className="mt-6">
              <div className="flex items-center justify-between text-sm text-ink/60">
                <span>
                  {WEEKDAY.format(planDate)}, {DATE.format(planDate)}
                </span>
                <span>{planDay.day === today ? "heute" : planOk ? "erledigt" : planPast ? "vorbei" : ""}</span>
              </div>
              <h3 className="mt-1 text-2xl font-light leading-tight tracking-tight">{planDay.title}</h3>
              <ul className="mt-4 space-y-2.5 text-[15px] text-ink/80">
                {planDay.tasks.map((t) => (
                  <li key={t} className="flex gap-3">
                    <span className="mt-[0.55em] h-1.5 w-1.5 shrink-0 rounded-full bg-marker shadow-[0_0_8px_rgba(233,230,74,0.7)]" />
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
              {planDay.cram && (
                <Button variant="white" size="sm" className="mt-5" trailing onClick={() => startCram(planDay.cram!, CRAM_TITLE[planDay.cram!])}>
                  {CRAM_TITLE[planDay.cram]} starten
                </Button>
              )}
            </div>
          </section>

          <QuizSetup stats={quiz} onStart={onQuiz} />

          {/* Extra-Runden */}
          <section className="glass p-5 sm:p-6">
            <h2 className="text-xl font-light">Extra-Runden</h2>
            <p className="text-sm text-ink/55">Ändern deinen Plan nicht, du übst einfach zusätzlich.</p>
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
            <div className="mt-5 space-y-1">
              {DECKS.map((d) => {
                const ids = CARDS.filter((x) => x.deck === d.id);
                const ok = ids.filter((x) => isSolid(states[x.id])).length;
                const seen = ids.filter((x) => states[x.id] && states[x.id].phase !== "new").length;
                return (
                  <button
                    key={d.id}
                    onClick={() => startCram(`deck:${d.id}`, deckLabel(d))}
                    className="block w-full rounded-2xl px-3 py-2.5 text-left transition hover:bg-white/[0.07] active:scale-[0.99]"
                  >
                    <div className="flex justify-between gap-3 text-sm">
                      <span className="truncate">{deckLabel(d)}</span>
                      <span className="shrink-0 tabular-nums text-ink/55">
                        {ok}/{ids.length}
                      </span>
                    </div>
                    <div className="mt-2 h-[3px] overflow-hidden rounded-full bg-white/10">
                      <div className="h-full rounded-full bg-ink/40" style={{ width: `${(seen / ids.length) * 100}%` }}>
                        <div className="h-full rounded-full bg-sage" style={{ width: seen ? `${(ok / seen) * 100}%` : 0 }} />
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Einstellungen */}
          <section className="glass p-2">
            <div className="flex items-center gap-4 p-3">
              <div className="min-w-0 flex-1">
                <div className="text-base font-medium">Ton</div>
                <div className="text-sm leading-snug text-ink/55">{sound.muted ? "Stumm. Die App macht keine Geräusche." : "An. Klicks, Treffer und Ergebnisse sind zu hören."}</div>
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
          </section>
        </div>
      </div>
    </main>
  );
}
