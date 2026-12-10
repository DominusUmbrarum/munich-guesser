import type { DotStatus } from "@/lib/charts";
import type { Priority } from "@/lib/topics";

/**
 * Optik der Diagramme je Design. Die Aura-Farben kommen aus CSS-Variablen und folgen dadurch Dunkel/Hell,
 * „Klassisch“ nutzt die alte Palette. Neue Diagramme bekommen ihre Farben von hier, nie fest eingebaut.
 */
export type Skin = {
  classic: boolean;
  muted: string;
  faint: string;
  title: string;
  track: string;
  panel: string;
  tabOn: string;
  tabOff: string;
  dot: Record<DotStatus, string>;
  /** Klausur-relevanter Punkt: Ring um den Punkt */
  examRing: string;
  bar: { right: string; wrong: string; plan: string; today: string };
  priority: Record<Priority, string>;
  weight: { exam: string; practice: string };
  chip: { missing: string; thin: string };
};

export const AURA: Skin = {
  classic: false,
  muted: "text-ink/60",
  faint: "text-ink/40",
  title: "text-[15px]",
  track: "bg-fg/10",
  panel: "rounded-2xl bg-fg/[0.05] p-4",
  tabOn: "",
  tabOff: "",
  dot: { solid: "bg-sage", right: "bg-sage", learning: "bg-cobalt", wrong: "bg-rose", fresh: "bg-fg/20", open: "bg-fg/20" },
  examRing: "shadow-[0_0_0_1.5px_rgb(var(--ink)/0.8)]",
  bar: { right: "bg-sage", wrong: "bg-rose", plan: "bg-ink/55", today: "text-ink" },
  priority: { High: "bg-rose/20 text-rose-ink", Medium: "bg-marker/20 text-marker-ink", Low: "bg-fg/10 text-ink/60" },
  weight: { exam: "bg-ink/70", practice: "bg-ink/25" },
  chip: { missing: "bg-rose/15 text-rose-ink hover:bg-rose/25", thin: "bg-marker/15 text-marker-ink hover:bg-marker/25" },
};

export const CLASSIC: Skin = {
  classic: true,
  muted: "text-white/60 font-bold",
  faint: "text-white/40",
  title: "font-display text-base font-extrabold",
  track: "bg-white/10",
  panel: "rounded-2xl bg-white/5 p-4",
  tabOn: "bg-brezn text-night",
  tabOff: "bg-white/10 text-white hover:bg-white/20",
  dot: { solid: "bg-wiesn", right: "bg-wiesn", learning: "bg-brezn", wrong: "bg-hit", fresh: "bg-white/25", open: "bg-white/25" },
  examRing: "shadow-[0_0_0_1.5px_rgba(255,255,255,0.85)]",
  bar: { right: "bg-wiesn", wrong: "bg-hit", plan: "bg-white/60", today: "text-brezn" },
  priority: { High: "bg-hit/25 text-hit", Medium: "bg-brezn/25 text-brezn", Low: "bg-white/10 text-white/60" },
  weight: { exam: "bg-isar-light", practice: "bg-isar/50" },
  chip: { missing: "bg-hit/20 text-hit hover:bg-hit/30", thin: "bg-brezn/20 text-brezn hover:bg-brezn/30" },
};
