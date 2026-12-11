"use client";
import type { DayBar } from "@/lib/charts";
import { parseDay } from "@/lib/srs";
import type { Skin } from "./skin";

const WD = new Intl.DateTimeFormat("de-DE", { weekday: "short" });
const DT = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "numeric" });
const H = 132; // Höhe der Balkenfläche in px

/** Balken je Lerntag bis zur Klausur: richtige und falsche Antworten, darunter die neuen Karten laut Plan. */
export function DaysChart({ bars, skin }: { bars: DayBar[]; skin: Skin }) {
  const max = Math.max(20, ...bars.map((b) => b.reviews));
  const step = max > 120 ? 50 : max > 60 ? 20 : 10;
  const ticks = Array.from({ length: Math.floor(max / step) }, (_, i) => (i + 1) * step);
  return (
    <div>
      <div className="relative" style={{ height: H + 8 }}>
        {ticks.map((t) => (
          <div key={t} className="pointer-events-none absolute inset-x-0 flex items-center gap-2" style={{ bottom: (t / max) * (H - 18) + 4 }}>
            <span className={`w-6 text-right text-[10px] tabular-nums ${skin.faint}`}>{t}</span>
            <span className={`h-px flex-1 ${skin.track}`} />
          </div>
        ))}
        <div className="absolute inset-x-0 bottom-1 top-0 flex items-end gap-1.5 pl-8 sm:gap-2.5">
          {bars.map((b) => {
            const d = parseDay(b.day);
            return (
              <div key={b.day} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${WD.format(d)}, ${DT.format(d)}: ${b.reviews} Antworten (${b.correct} richtig, ${b.wrong} falsch)`}>
                {b.reviews > 0 && <span className={`mb-1 text-[11px] tabular-nums ${b.today ? skin.bar.today : skin.muted}`}>{b.reviews}</span>}
                <div className={`flex w-full max-w-9 flex-col justify-end overflow-hidden rounded-t-lg ${b.future ? "opacity-40" : ""}`} style={{ height: Math.max(b.reviews ? 3 : 0, (b.reviews / max) * (H - 18)) }}>
                  {b.wrong > 0 && <div className={skin.bar.wrong} style={{ flex: b.wrong }} />}
                  {b.correct > 0 && <div className={skin.bar.right} style={{ flex: b.correct }} />}
                </div>
                {b.reviews === 0 && <span className={`h-[3px] w-full max-w-9 rounded-full ${skin.track}`} />}
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex gap-1.5 pl-8 sm:gap-2.5">
        {bars.map((b) => {
          const d = parseDay(b.day);
          const short = b.planNew > 0 && !b.future && b.newDone < b.planNew;
          return (
            <div key={b.day} className={`min-w-0 flex-1 text-center ${b.future ? "opacity-60" : ""}`}>
              <div className="mx-auto mt-2 h-1 w-5 rounded-full" style={{ background: b.color }} />
              <div className={`mt-1.5 text-xs ${b.today ? `${skin.bar.today} font-semibold` : skin.muted}`}>{WD.format(d).replace(".", "")}</div>
              <div className={`text-[10px] tabular-nums ${skin.faint}`}>{DT.format(d)}</div>
              <div className={`mt-1 text-[10px] tabular-nums leading-tight ${short ? "text-rose-ink" : skin.muted}`} title="neue Karten: geschafft / laut Plan">
                {b.planNew > 0 ? `${b.newDone}/${b.planNew}` : "–"}
              </div>
            </div>
          );
        })}
      </div>
      <p className={`mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs ${skin.muted}`}>
        <Legend cls={skin.bar.right} label="richtig" />
        <Legend cls={skin.bar.wrong} label="falsch" />
        <span>Zahl unter dem Tag: neue Karten geschafft / laut Plan</span>
      </p>
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={`h-2.5 w-2.5 rounded-sm ${cls}`} />
      {label}
    </span>
  );
}
