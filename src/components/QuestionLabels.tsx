import { CONF_LABEL, type Conf, type Question } from "@/lib/questions";

/** Farbe je Belastbarkeit: grün = sicher, gelb = ziemlich sicher, rot = nicht blind vertrauen, grau = inoffiziell. */
const AURA: Record<Conf | "neutral", string> = {
  sicher: "bg-sage/20 text-sage-ink ring-sage/50",
  "ziemlich sicher": "bg-marker/20 text-marker-ink ring-marker/50",
  unsicher: "bg-rose/20 text-rose-ink ring-rose/50",
  geschätzt: "bg-rose/20 text-rose-ink ring-rose/50",
  inoffiziell: "bg-fg/[0.07] text-ink/70 ring-fg/15",
  neutral: "bg-fg/[0.07] text-ink/65 ring-fg/15",
};
const CLASSIC: Record<Conf | "neutral", string> = {
  sicher: "bg-wiesn/20 text-wiesn ring-wiesn/50",
  "ziemlich sicher": "bg-brezn/20 text-brezn ring-brezn/50",
  unsicher: "bg-hit/20 text-hit ring-hit/60",
  geschätzt: "bg-hit/20 text-hit ring-hit/60",
  inoffiziell: "bg-white/10 text-white/75 ring-white/20",
  neutral: "bg-white/10 text-white/70 ring-white/15",
};
const ICON: Record<Conf, string> = { sicher: "✓", "ziemlich sicher": "~", unsicher: "!", geschätzt: "?", inoffiziell: "i" };

/** Kleine Labels einer Karte: Klausur (bei neuen Fragen), Sicherheit der Lösung und Hinweise wie „Variante“. */
export function QuestionLabels({ q, skin = "aura", withSub = true }: { q: Question; skin?: "aura" | "classic"; withSub?: boolean }) {
  if (q.kind !== "neu" || (!q.conf && !q.hints?.length && !withSub)) return null;
  const base = "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset";
  const tone = skin === "classic" ? CLASSIC : AURA;
  const neutral = tone.neutral;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {withSub && <span className={`${base} ${neutral}`}>{q.sub}</span>}
      {q.conf && (
        <span className={`${base} ${tone[q.conf]}`} title={q.conf === "inoffiziell" ? "Nicht der offizielle Lösungsschlüssel" : "Nicht offiziell: nicht blind vertrauen"}>
          <span aria-hidden>{ICON[q.conf]}</span>
          {CONF_LABEL[q.conf]}
        </span>
      )}
      {q.hints?.map((h) => (
        <span key={h} className={`${base} ${neutral}`}>
          {h}
        </span>
      ))}
    </div>
  );
}
