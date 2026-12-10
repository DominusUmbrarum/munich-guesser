"use client";
import { motion, type HTMLMotionProps } from "framer-motion";
import { play } from "@/lib/sound";

/* ---------- Symbole ---------- */
const PATHS = {
  arrow: "M5 12h14M13 6l6 6-6 6",
  arrowUpRight: "M7 17 17 7M8 7h9v9",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5 10 17.5 19 7.5",
  back: "M19 12H5M11 6l-6 6 6 6",
} as const;
export function Icon({ name, size = 18, className }: { name: keyof typeof PATHS; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d={PATHS[name]} />
    </svg>
  );
}

/* ---------- Button: Pille mit rundem Aktionsknopf am Ende ---------- */
type Variant = "primary" | "blue" | "ghost" | "danger" | "white" | "green";
const VARIANTS: Record<Variant, { box: string; knob: string }> = {
  primary: { box: "bg-ink text-void hover:bg-white", knob: "bg-void text-ink" },
  blue: { box: "bg-cobalt text-white hover:brightness-110", knob: "bg-white text-cobalt" },
  white: { box: "bg-white/10 text-ink hover:bg-white/[0.16] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.18)]", knob: "bg-ink text-void" },
  danger: { box: "bg-rose text-void hover:brightness-110", knob: "bg-void text-rose" },
  green: { box: "bg-sage text-void hover:brightness-105", knob: "bg-void text-sage" },
  ghost: { box: "bg-white/[0.08] text-ink hover:bg-white/[0.14]", knob: "bg-ink text-void" },
};
const SIZES = {
  sm: { box: "h-10 pl-4 text-sm", pad: "pr-4", knob: "h-7 w-7", gap: "gap-3" },
  md: { box: "h-12 pl-6 text-base", pad: "pr-6", knob: "h-8 w-8", gap: "gap-3" },
  lg: { box: "h-14 pl-7 text-lg", pad: "pr-7", knob: "h-10 w-10", gap: "gap-4" },
};

type ButtonProps = Omit<HTMLMotionProps<"button">, "children"> & {
  variant?: Variant;
  size?: keyof typeof SIZES;
  silent?: boolean;
  /** Runder Knopf rechts: true = Pfeil, sonst eigenes Symbol */
  trailing?: boolean | React.ReactNode;
  children?: React.ReactNode;
};

export function Button({ variant = "primary", size = "md", silent, trailing, className = "", onPointerDown, disabled, children, ...rest }: ButtonProps) {
  const v = VARIANTS[variant];
  const s = SIZES[size];
  return (
    <motion.button
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={{ type: "spring", stiffness: 500, damping: 30 }}
      disabled={disabled}
      onPointerDown={(e) => {
        if (!silent && !disabled) play("click");
        onPointerDown?.(e);
      }}
      className={`inline-flex select-none items-center justify-center rounded-full font-medium leading-none tracking-tight transition-[background-color,filter] disabled:cursor-not-allowed disabled:opacity-40 ${v.box} ${s.box} ${s.gap} ${trailing ? "pr-1.5" : s.pad} ${className}`}
      {...rest}
    >
      <span>{children}</span>
      {trailing && (
        <span className={`grid shrink-0 place-items-center rounded-full ${v.knob} ${s.knob}`}>{trailing === true ? <Icon name="arrow" size={size === "lg" ? 20 : 16} /> : trailing}</span>
      )}
    </motion.button>
  );
}

/* ---------- Schalter: Pille mit Knopf ---------- */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-[3.75rem] shrink-0 rounded-full transition-colors duration-300 ${checked ? "bg-sage/90" : "bg-white/15"}`}
    >
      <span className={`absolute top-1/2 -translate-y-1/2 text-[11px] font-medium transition-opacity ${checked ? "left-3 text-void opacity-80" : "right-3 text-ink/60"}`}>{checked ? "An" : "Aus"}</span>
      <span className={`absolute top-1 h-6 w-6 rounded-full bg-white shadow-md transition-all duration-300 ${checked ? "left-[calc(100%-1.75rem)]" : "left-1"}`} />
    </button>
  );
}

/* ---------- Punktmatrix-Ziffern (5×7) ---------- */
const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
  "✓": ["00000", "00001", "00010", "00100", "10100", "01000", "00000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  "%": ["11001", "11010", "00010", "00100", "01000", "01011", "10011"],
  ".": ["0", "0", "0", "0", "0", "0", "1"],
};
/** Große Zahl aus Punkten, wie die Anzeige eines Messgeräts. `pitch` = Abstand der Punkte in px. */
export function DotNumber({ text, pitch = 10, color = "#F3F0EA", glow = true, className = "" }: { text: string | number; pitch?: number; color?: string; glow?: boolean; className?: string }) {
  const chars = String(text).split("");
  const gap = 1.6; // Lücke zwischen Ziffern in Punktabständen
  const widths = chars.map((c) => (GLYPHS[c] ? GLYPHS[c][0].length : 2));
  const total = widths.reduce((a, w) => a + w, 0) + gap * (chars.length - 1);
  const r = pitch * 0.34;
  let x = 0;
  const dots: React.ReactNode[] = [];
  chars.forEach((ch, ci) => {
    const g = GLYPHS[ch];
    if (g)
      g.forEach((row, ry) =>
        [...row].forEach((v, rx) => {
          if (v === "1") dots.push(<circle key={`${ci}-${ry}-${rx}`} cx={(x + rx + 0.5) * pitch} cy={(ry + 0.5) * pitch} r={r} />);
        }),
      );
    x += widths[ci] + gap;
  });
  return (
    <svg
      role="img"
      aria-label={String(text)}
      width={total * pitch}
      height={7 * pitch}
      viewBox={`0 0 ${total * pitch} ${7 * pitch}`}
      fill={color}
      className={className}
      style={glow ? { filter: `drop-shadow(0 0 ${pitch * 0.5}px ${color}66)` } : undefined}
    >
      {dots}
    </svg>
  );
}

/* ---------- Strichskala mit gelber Marke ---------- */
export function Ruler({ count, marker, every = 5, lit, className = "" }: { count: number; marker?: number; every?: number; lit?: number; className?: string }) {
  return (
    <div aria-hidden className={`flex h-9 items-center justify-between ${className}`}>
      {Array.from({ length: count }, (_, i) => {
        const hi = i % every === 0;
        const isMarker = marker === i;
        const on = lit !== undefined ? i < lit : true;
        return (
          <span
            key={i}
            className={`w-px rounded-full ${isMarker ? "h-9 w-[2px] bg-marker shadow-[0_0_10px_rgba(233,230,74,0.8)]" : hi ? "h-5" : "h-3"} ${isMarker ? "" : on ? "bg-ink/60" : "bg-ink/20"}`}
          />
        );
      })}
    </div>
  );
}

/* ---------- Runder Tagesknopf (M D M D F) ---------- */
export function DayPill({ label, selected, done, onClick, title }: { label: string; selected?: boolean; done?: boolean; onClick?: () => void; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={selected}
      className={`relative grid aspect-square min-w-0 flex-1 place-items-center rounded-full text-sm font-medium transition active:scale-95 ${
        selected ? "bg-ink text-void shadow-[0_0_24px_rgba(243,240,234,0.35)]" : "text-ink/75 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.16)] hover:bg-white/10"
      }`}
    >
      {label}
      {done && <span className={`absolute bottom-1.5 h-1 w-1 rounded-full ${selected ? "bg-void" : "bg-sage"}`} />}
    </button>
  );
}

/* ---------- Ring aus Strichen ---------- */
export function Ring({ value, size = 120, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const n = 60;
  const v = Math.max(0, Math.min(1, value));
  const lit = Math.round(v * n);
  const c = size / 2;
  const outer = c - 2;
  const inner = c - 12;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden>
        {Array.from({ length: n }, (_, i) => {
          const a = (i / n) * Math.PI * 2 - Math.PI / 2;
          const on = i < lit;
          return (
            <line
              key={i}
              x1={c + Math.cos(a) * inner}
              y1={c + Math.sin(a) * inner}
              x2={c + Math.cos(a) * outer}
              y2={c + Math.sin(a) * outer}
              stroke={on ? (v >= 1 ? "#9CC6AA" : "#F3F0EA") : "rgba(243,240,234,0.18)"}
              strokeWidth={1.6}
              strokeLinecap="round"
            />
          );
        })}
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
