"use client";
import { motion, type HTMLMotionProps } from "framer-motion";
import { play } from "@/lib/sound";

type Variant = "primary" | "blue" | "ghost" | "danger" | "white" | "green";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-brezn text-night shadow-[0_5px_0_0_#B98300] hover:brightness-105",
  blue: "bg-isar text-white shadow-[0_5px_0_0_#0E3FA8] hover:brightness-110",
  white: "bg-white text-night shadow-[0_5px_0_0_#B7CDEA] hover:brightness-95",
  danger: "bg-hit text-white shadow-[0_5px_0_0_#B3213D] hover:brightness-110",
  green: "bg-wiesn text-night shadow-[0_5px_0_0_#1A9B74] hover:brightness-105",
  ghost: "bg-white/10 text-white hover:bg-white/20",
};
const SIZES = { sm: "px-4 py-2 text-sm", md: "px-6 py-3 text-lg", lg: "px-8 py-4 text-2xl" };

type ButtonProps = HTMLMotionProps<"button"> & { variant?: Variant; size?: keyof typeof SIZES; silent?: boolean };

export function Button({ variant = "primary", size = "md", silent, className = "", onPointerDown, disabled, ...rest }: ButtonProps) {
  return (
    <motion.button
      whileHover={disabled ? undefined : { scale: 1.03, y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.95, y: 3 }}
      transition={{ type: "spring", stiffness: 500, damping: 22 }}
      disabled={disabled}
      onPointerDown={(e) => {
        if (!silent && !disabled) play("click");
        onPointerDown?.(e);
      }}
      className={`inline-flex select-none items-center justify-center gap-2 rounded-full font-display font-extrabold leading-none tracking-wide transition-[filter,background-color] disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none ${VARIANTS[variant]} ${SIZES[size]} ${className}`}
      {...rest}
    />
  );
}

/** Fortschrittsring (SVG). */
export function Ring({ value, size = 120, stroke = 12, children }: { value: number; size?: number; stroke?: number; children?: React.ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.12)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={v >= 1 ? "#2ED8A3" : "#FFC531"}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ type: "spring", damping: 20 }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">{children}</div>
    </div>
  );
}
