"use client";
import { EXAM_COUNT, EXAM_SECONDS } from "@/lib/exam";
import { Button as AuraButton } from "./ui";
import { Button as ClassicButton } from "./classic/ui";

export function ExamTile({ classic, onStart }: { classic: boolean; onStart: () => void }) {
  const Button = classic ? ClassicButton : AuraButton;
  const mins = EXAM_SECONDS / 60;
  return (
    <section className={classic ? "cl-glass p-5" : "glass flex flex-col p-5 sm:p-6 lg:col-span-5"}>
      <h2 className={classic ? "font-display text-2xl font-extrabold" : "text-xl font-light"}>{classic ? "📝 Probeklausur" : "Probeklausur"}</h2>
      <p className={classic ? "text-sm font-bold text-white/60" : "text-sm text-ink/55"}>
        {EXAM_COUNT} Fragen in {mins} Minuten, jedes Mal neu gemischt. Auswertung erst am Ende.
      </p>
      <div className="mt-4">
        <Button size="lg" {...(classic ? {} : { trailing: true })} onClick={onStart}>
          Klausur starten
        </Button>
      </div>
    </section>
  );
}
