"use client";
import { useEffect, useState } from "react";
import { EXAM_COUNT, EXAM_SECONDS, clampShare, historyKey, loadShare, parseHistory, shareKey, type ExamResult } from "@/lib/exam";
import { Button as AuraButton, Ruler } from "./ui";
import { Button as ClassicButton } from "./classic/ui";

export function ExamTile({ uid, classic, onStart }: { uid: string; classic: boolean; onStart: () => void }) {
  const Button = classic ? ClassicButton : AuraButton;
  const [history, setHistory] = useState<ExamResult[]>([]);
  const [share, setShareState] = useState(60);

  useEffect(() => {
    setShareState(loadShare());
    const load = () => {
      try {
        setHistory(parseHistory(localStorage.getItem(historyKey(uid))));
      } catch {}
    };
    load();
    window.addEventListener("eship-exam-history", load);
    return () => window.removeEventListener("eship-exam-history", load);
  }, [uid]);

  const setShare = (v: number) => {
    const n = clampShare(v);
    setShareState(n);
    try {
      localStorage.setItem(shareKey, String(n));
    } catch {}
  };

  const real = Math.round((EXAM_COUNT * share) / 100);
  const facts = [
    { v: String(EXAM_COUNT), l: "Fragen" },
    { v: `${EXAM_SECONDS / 60}′`, l: "Minuten" },
    { v: String(real), l: "Altklausur" },
  ];
  const muted = classic ? "text-white/60" : "text-ink/55";
  const best = history.length ? Math.max(...history.map((r) => r.pct)) : 0;
  const avg = history.length ? Math.round(history.reduce((a, r) => a + r.pct, 0) / history.length) : 0;

  return (
    <section className={classic ? "cl-glass flex flex-col gap-5 p-5" : "glass flex h-full flex-col gap-5 p-5 sm:p-6 lg:col-span-5"}>
      <div>
        <h2 className={classic ? "font-display text-2xl font-extrabold" : "text-xl font-light"}>{classic ? "📝 Probeklausur" : "Probeklausur"}</h2>
        <p className={`mt-0.5 text-sm ${classic ? "font-bold" : ""} ${muted}`}>Jedes Mal neu gemischt. Auswertung erst am Ende, ein laufender Stand bleibt gespeichert.</p>
      </div>

      <div className={`grid grid-cols-3 text-center ${classic ? "gap-3" : "divide-x divide-fg/10"}`}>
        {facts.map((f) => (
          <div key={f.l} className={classic ? "rounded-2xl bg-white/10 p-3" : "px-2"}>
            <div className={classic ? "font-display text-3xl font-extrabold tabular-nums" : "text-3xl font-light tabular-nums"}>{f.v}</div>
            <div className={`text-xs ${classic ? "font-bold" : ""} ${muted}`}>{f.l}</div>
          </div>
        ))}
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-3">
          <div className={classic ? "font-display text-lg font-extrabold" : "text-sm text-ink"}>Anteil Altklausur</div>
          <div className={classic ? "font-display text-2xl font-extrabold tabular-nums" : "text-2xl font-light tabular-nums"}>{share}%</div>
        </div>
        {classic ? (
          <input type="range" min={0} max={100} step={10} value={share} onChange={(e) => setShare(Number(e.target.value))} aria-label="Anteil Altklausur" className="mt-2 w-full accent-brezn" />
        ) : (
          <div className="ruler-wrap relative mt-2 cursor-ew-resize" title="Ziehen oder Pfeiltasten">
            <Ruler count={51} every={5} pos={share / 100} />
            <input
              type="range"
              min={0}
              max={100}
              step={10}
              value={share}
              aria-label="Anteil Altklausur"
              aria-valuetext={`${share} Prozent Altklausur`}
              onChange={(e) => setShare(Number(e.target.value))}
              className="ruler-range absolute inset-0 h-full w-full cursor-ew-resize"
            />
          </div>
        )}
        <p className={`mt-1 text-xs tabular-nums ${classic ? "font-bold" : ""} ${muted}`}>
          {real} Altklausur · {EXAM_COUNT - real} Übung
        </p>
      </div>

      <div className="flex min-h-24 flex-1 flex-col">
        <div className="flex items-baseline justify-between gap-3">
          <div className={classic ? "font-display text-lg font-extrabold" : "text-sm text-ink"}>Verlauf</div>
          {history.length > 0 && (
            <div className={`text-xs tabular-nums ${muted}`}>
              Bestwert {best}% · Schnitt {avg}% · {history.length} {history.length === 1 ? "Klausur" : "Klausuren"}
            </div>
          )}
        </div>
        {history.length > 0 ? (
          <div className="mt-3 flex min-h-16 flex-1 items-end gap-1" role="img" aria-label="Ergebnisse der letzten Klausuren">
            {history.slice(-15).map((r, k, arr) => (
              <div key={r.t} className="flex h-full flex-1 flex-col justify-end" title={`${new Date(r.t).toLocaleDateString("de-DE")}: ${r.pct}%`}>
                <div className={`w-full rounded-t ${classic ? "bg-isar" : "bg-cobalt"} ${k === arr.length - 1 ? "" : "opacity-60"}`} style={{ height: `${Math.max(r.pct, 4)}%` }} />
              </div>
            ))}
          </div>
        ) : (
          <div className={`mt-3 grid flex-1 place-items-center rounded-2xl border border-dashed p-4 text-center text-sm ${classic ? "border-white/20" : "border-fg/15"} ${muted}`}>
            Nach der ersten vollen Klausur siehst du hier deinen Verlauf.
          </div>
        )}
      </div>

      <div className="mt-auto">
        <Button size="lg" className="w-full justify-between" {...(classic ? {} : { trailing: true })} onClick={onStart}>
          Klausur starten
        </Button>
      </div>
    </section>
  );
}
