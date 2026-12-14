import type { DotStatus } from "@/lib/charts";
import type { Priority } from "@/lib/topics";

/**
 * Optik der Diagramme. Die Farben kommen aus CSS-Variablen und folgen dadurch Dunkel/Hell.
 * Neue Diagramme bekommen ihre Farben von hier, nie fest eingebaut.
 */
export type Skin = {
  muted: string;
  faint: string;
  title: string;
  track: string;
  panel: string;
  dot: Record<DotStatus, string>;
  /** Klausur-relevanter Punkt (so ähnlich schon einmal gefragt): gelber Ring um den Punkt */
  examRing: string;
  bar: { right: string; wrong: string; plan: string; today: string };
  priority: Record<Priority, string>;
  /** Volle Farbe je Priorität für kleine Markierungen */
  prioDot: Record<Priority, string>;
  band: string;
  weight: { exam: string; practice: string };
  chip: { missing: string; thin: string };
};

export const AURA: Skin = {
  muted: "text-ink/60",
  faint: "text-ink/40",
  title: "text-[15px]",
  track: "bg-fg/10",
  panel: "rounded-2xl bg-fg/[0.05] p-4",
  dot: { again: "bg-rose", hard: "bg-ember", good: "bg-sage", easy: "bg-cobalt", seen: "bg-fg/50", right: "bg-sage", wrong: "bg-rose", fresh: "bg-fg/20", open: "bg-fg/20" },
  examRing: "shadow-[0_0_0_2px_rgb(var(--marker))]",
  bar: { right: "bg-sage", wrong: "bg-rose", plan: "bg-ink/55", today: "text-ink" },
  priority: { High: "bg-rose/20 text-rose-ink", Medium: "bg-marker/20 text-marker-ink", Low: "bg-fg/10 text-ink/60" },
  prioDot: { High: "bg-rose", Medium: "bg-marker", Low: "bg-fg/25" },
  band: "bg-fg/[0.05]",
  weight: { exam: "bg-ink/70", practice: "bg-ink/25" },
  chip: { missing: "bg-rose/15 text-rose-ink hover:bg-rose/25", thin: "bg-marker/15 text-marker-ink hover:bg-marker/25" },
};

