"use client";
import { Seg } from "../ui";
import type { Skin } from "./skin";

/** Umschalter zwischen Diagrammen (Glaslinse). */
export function Tabs<T extends string>({ value, onChange, options, label, className = "" }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[]; skin?: Skin; label: string; className?: string }) {
  return <Seg<T> value={value} onChange={onChange} options={options} label={label} className={className} />;
}
