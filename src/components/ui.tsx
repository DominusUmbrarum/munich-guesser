"use client";
import { motion, type HTMLMotionProps } from "framer-motion";
import { useId } from "react";
import { play } from "@/lib/sound";

/* ---------- Symbole ---------- */
const PATHS = {
  arrow: "M5 12h14M13 6l6 6-6 6",
  arrowUpRight: "M7 17 17 7M8 7h9v9",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5 10 17.5 19 7.5",
  back: "M19 12H5M11 6l-6 6 6 6",
  up: "M12 19V5M6 11l6-6 6 6",
  down: "M12 5v14M6 13l6 6 6-6",
  flag: "M6 21V4M6 4.5c4-2 7 2 12 0v9c-5 2-8-2-12 0",
  skip: "M5 6l7 6-7 6M13 6l6 6-6 6",
  sun: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4",
  moon: "M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5Z",
  mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3ZM5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3",
  stop: "M8 8h8v8H8z",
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
  primary: { box: "bg-ink text-void hover:bg-ink/90", knob: "bg-void text-ink" },
  blue: { box: "bg-cobalt text-white hover:brightness-110", knob: "bg-white text-cobalt" },
  white: { box: "lens text-ink hover:bg-fg/[0.08]", knob: "bg-ink text-void" },
  danger: { box: "bg-rose text-white hover:brightness-110", knob: "bg-white text-rose" },
  green: { box: "bg-sage text-[#0B0B0D] hover:brightness-105", knob: "bg-[#0B0B0D] text-sage" },
  ghost: { box: "bg-fg/[0.08] text-ink hover:bg-fg/[0.14]", knob: "bg-ink text-void" },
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

/* ---------- Kleiner Glasknopf (Kopfzeile, Symbole) ---------- */
export function LensButton({ className = "", ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button {...rest} className={`lens inline-flex h-10 select-none items-center justify-center gap-2 rounded-full px-4 text-sm text-ink transition hover:bg-fg/[0.1] active:scale-95 ${className}`} />;
}

/* ---------- Schalter: Pille, Knopf aus Glas ---------- */
export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative h-8 w-[3.75rem] shrink-0 rounded-full shadow-[inset_0_1px_3px_rgba(0,0,0,0.3)] transition-colors duration-300 ${checked ? "bg-sage" : "bg-fg/20"}`}
    >
      <span className={`absolute top-1/2 -translate-y-1/2 text-[11px] font-medium transition-opacity ${checked ? "left-3 text-[#0B0B0D]/70" : "right-3 text-ink/55"}`}>{checked ? "An" : "Aus"}</span>
      <span
        className={`absolute top-1 h-6 w-6 rounded-full bg-white/95 shadow-[inset_0_1px_1px_#fff,inset_0_-1px_2px_rgba(0,0,0,0.15),0_2px_8px_rgba(0,0,0,0.35)] backdrop-blur transition-all duration-300 ${
          checked ? "left-[calc(100%-1.75rem)]" : "left-1"
        }`}
      />
    </button>
  );
}

/* ---------- Segmentierte Auswahl mit gleitender Glaslinse ---------- */
export function Seg<T extends string | number>({
  value,
  onChange,
  options,
  label,
  className = "",
}: {
  value: T;
  onChange: (v: T) => void;
  options: { v: T; label: string; hint?: string }[];
  label?: string;
  className?: string;
}) {
  const id = useId();
  return (
    <div className={`relative flex rounded-full bg-fg/[0.06] p-1 shadow-[inset_0_0_0_1px_rgb(var(--fg)/0.07)] ${className}`} role="radiogroup" aria-label={label}>
      {options.map((o) => {
        const on = value === o.v;
        return (
          <button
            key={String(o.v)}
            role="radio"
            aria-checked={on}
            onClick={() => onChange(o.v)}
            className={`relative flex-1 rounded-full px-2 py-2 text-sm leading-tight transition-colors active:scale-[0.97] ${on ? "font-medium text-ink" : "text-ink/60 hover:text-ink"}`}
          >
            {on && <motion.span layoutId={`seg-${id}`} className="lens absolute inset-0 rounded-full" transition={{ type: "spring", stiffness: 420, damping: 36 }} />}
            <span className="relative block">{o.label}</span>
            {o.hint && <span className={`relative block text-[11px] font-normal tabular-nums ${on ? "text-ink/60" : "text-ink/40"}`}>{o.hint}</span>}
          </button>
        );
      })}
    </div>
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
/** Große Zahl aus Punkten, wie die Anzeige eines Messgeräts. `pitch` = Abstand der Punkte in px; Farbe = Textfarbe. */
export function DotNumber({ text, pitch = 10, color, className = "" }: { text: string | number; pitch?: number; color?: string; className?: string }) {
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
      fill="currentColor"
      className={`dotnum shrink-0 ${className}`}
      style={{ color: color ?? undefined, ["--dot-glow" as string]: `${Math.round(pitch * 0.5)}px` }}
    >
      {dots}
    </svg>
  );
}

/* ---------- Strichskala mit gelber Marke ---------- */
/**
 * `marker` = Strich, auf dem die Marke sitzt (Skala mit festen Stufen).
 * `pos` = Stelle 0…1 (stufenlos, die Marke gleitet).
 */
export function Ruler({
  count,
  marker,
  pos,
  every = 5,
  lit,
  className = "",
  height = "h-9",
}: {
  count: number;
  marker?: number;
  pos?: number;
  every?: number;
  lit?: number;
  className?: string;
  height?: string;
}) {
  const hasPos = pos !== undefined;
  const p = hasPos ? Math.max(0, Math.min(1, pos)) : 0;
  return (
    <div aria-hidden className={`relative flex items-center justify-between ${height} ${className}`}>
      {Array.from({ length: count }, (_, i) => {
        const hi = i % every === 0;
        const on = hasPos ? i / (count - 1) <= p + 1e-6 : lit !== undefined ? i < lit : true;
        const isMarker = !hasPos && marker === i;
        return (
          <span
            key={i}
            className={`rounded-full ${isMarker ? "h-full w-[2px] bg-marker shadow-[0_0_10px_rgb(var(--marker)/0.7)]" : `w-px ${hi ? "h-[55%]" : "h-[34%]"} ${on ? "bg-ink/65" : "bg-ink/20"}`}`}
          />
        );
      })}
      {hasPos && (
        <span
          className="absolute top-0 h-full w-[2px] -translate-x-1/2 rounded-full bg-marker shadow-[0_0_10px_rgb(var(--marker)/0.7)] transition-[left] duration-100 ease-out"
          style={{ left: `${p * 100}%` }}
        />
      )}
    </div>
  );
}

/* ---------- Runder Tagesknopf (M D M D F), in der Farbe seines Tages ---------- */
export function DayPill({ label, selected, done, color, onClick, title }: { label: string; selected?: boolean; done?: boolean; color: string; onClick?: () => void; title?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-pressed={selected}
      aria-label={title}
      className={`relative grid aspect-square min-w-0 flex-1 place-items-center rounded-full text-sm font-medium transition active:scale-95 ${selected ? "text-[#0B0B0D]" : "text-ink/80 hover:bg-fg/10"}`}
      style={selected ? { background: color, boxShadow: `0 0 22px ${color}88, inset 0 1px 0 rgba(255,255,255,0.5)` } : { boxShadow: `inset 0 0 0 1.5px ${color}99` }}
    >
      {label}
      {done && <span className="absolute bottom-[0.4rem] h-1 w-1 rounded-full" style={{ background: selected ? "#0B0B0D" : color }} />}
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
              stroke={on ? (v >= 1 ? "#9CC6AA" : "rgb(var(--ink))") : "rgb(var(--ink) / 0.18)"}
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
