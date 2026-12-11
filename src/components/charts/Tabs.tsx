"use client";
import { Seg } from "../ui";
import type { Skin } from "./skin";

/** Umschalter zwischen Diagrammen: Glaslinse in Aura, Chips in Klassisch. */
export function Tabs<T extends string>({ value, onChange, options, skin, label, className = "" }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[]; skin: Skin; label: string; className?: string }) {
  if (!skin.classic) return <Seg<T> value={value} onChange={onChange} options={options} label={label} className={className} />;
  return (
    <div className={`flex flex-wrap gap-1.5 ${className}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.v} role="radio" aria-checked={value === o.v} onClick={() => onChange(o.v)} className={`cl-chip transition ${value === o.v ? skin.tabOn : skin.tabOff}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
