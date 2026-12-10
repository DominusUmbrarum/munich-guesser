"use client";
import { useEffect, useState } from "react";
import { EXAM_COUNT, EXAM_REAL_SHARE, EXAM_SECONDS, historyKey, parseHistory, type ExamResult } from "@/lib/exam";
import { Button as AuraButton } from "./ui";
import { Button as ClassicButton } from "./classic/ui";

export function ExamTile({ uid, classic, onStart }: { uid: string; classic: boolean; onStart: () => void }) {
  const [history, setHistory] = useState<ExamResult[]>([]);
  useEffect(() => {
    const load = () => {
      try {
        setHistory(parseHistory(localStorage.getItem(historyKey(uid))));
      } catch {}
    };
    load();
    window.addEventListener("eship-exam-history", load);
    return () => window.removeEventListener("eship-exam-history", load);
  }, [uid]);
  const last = history[history.length - 1];
  const Button = classic ? ClassicButton : AuraButton;
  const facts = [
    { v: String(EXAM_COUNT), l: "Fragen" },
    { v: `${EXAM_SECONDS / 60}′`, l: "Minuten" },
    { v: `${Math.round(EXAM_REAL_SHARE * 100)}%`, l: "Altklausur" },
  ];
  return (
    <section className={classic ? "cl-glass flex flex-col p-5" : "glass flex h-full flex-col p-5 sm:p-6 lg:col-span-5"}>
      <h2 className={classic ? "font-display text-2xl font-extrabold" : "text-xl font-light"}>{classic ? "📝 Probeklausur" : "Probeklausur"}</h2>
      <p className={classic ? "text-sm font-bold text-white/60" : "text-sm text-ink/55"}>Jedes Mal neu gemischt. Auswertung erst am Ende, ein laufender Stand bleibt gespeichert.</p>
      <div className={`mt-5 grid grid-cols-3 text-center ${classic ? "gap-3" : "divide-x divide-fg/10"}`}>
        {facts.map((f) => (
          <div key={f.l} className={classic ? "rounded-2xl bg-white/10 p-3" : "px-2"}>
            <div className={classic ? "font-display text-3xl font-extrabold tabular-nums" : "text-3xl font-light tabular-nums"}>{f.v}</div>
            <div className={classic ? "text-xs font-bold text-white/60" : "text-xs text-ink/55"}>{f.l}</div>
          </div>
        ))}
      </div>
      {last && (
        <p className={`mt-4 text-sm ${classic ? "font-bold text-white/70" : "text-ink/60"}`}>
          Zuletzt {last.pct}% · Bestwert {Math.max(...history.map((r) => r.pct))}% · {history.length} {history.length === 1 ? "Klausur" : "Klausuren"}
        </p>
      )}
      <div className="mt-auto pt-5">
        <Button size="lg" className="w-full justify-between" {...(classic ? {} : { trailing: true })} onClick={onStart}>
          Klausur starten
        </Button>
      </div>
    </section>
  );
}
