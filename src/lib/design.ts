"use client";
import { useSyncExternalStore } from "react";
import { K_DESIGN, K_THEME } from "./designBoot";

/** „aura" = neues Design, „classic" = das ursprüngliche. */
export type Design = "aura" | "classic";
/** Modus des neuen Designs. „auto" folgt dem Gerät. */
export type ThemePref = "dark" | "light" | "auto";

type Snap = { design: Design; pref: ThemePref };
const listeners = new Set<() => void>();

function read(): Snap {
  let design: Design = "aura";
  let pref: ThemePref = "dark";
  try {
    if (localStorage.getItem(K_DESIGN) === "classic") design = "classic";
    const t = localStorage.getItem(K_THEME);
    if (t === "light" || t === "auto") pref = t;
  } catch {}
  return { design, pref };
}

function snapshot(): string {
  const s = read();
  return `${s.design}|${s.pref}`;
}

function systemLight(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: light)").matches;
}

/** Schreibt Design und Modus auf <html>, damit CSS sie sieht (das Skript in layout.tsx tut dasselbe vor dem ersten Bild). */
function apply({ design, pref }: Snap) {
  const el = document.documentElement;
  const theme = design === "classic" ? "dark" : pref === "auto" ? (systemLight() ? "light" : "dark") : pref;
  el.dataset.design = design;
  el.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  const color = design === "classic" ? "#071A3D" : theme === "light" ? "#E7E8ED" : "#0B0B0D";
  if (meta) meta.setAttribute("content", color);
}

function sync() {
  apply(read());
  listeners.forEach((l) => l());
}

function subscribe(cb: () => void) {
  if (listeners.size === 0) {
    sync();
    if (typeof matchMedia === "function") matchMedia("(prefers-color-scheme: light)").addEventListener("change", onSystem);
    window.addEventListener("storage", sync);
  }
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
    if (listeners.size === 0) {
      if (typeof matchMedia === "function") matchMedia("(prefers-color-scheme: light)").removeEventListener("change", onSystem);
      window.removeEventListener("storage", sync);
    }
  };
}
function onSystem() {
  if (read().pref === "auto") apply(read());
}

export function setDesign(d: Design) {
  try {
    localStorage.setItem(K_DESIGN, d);
  } catch {}
  sync();
}
export function setThemePref(t: ThemePref) {
  try {
    localStorage.setItem(K_THEME, t);
  } catch {}
  sync();
}

/** Aktuelles Design und Modus; reagiert auf Änderungen in diesem und in anderen Tabs. */
export function useDesign() {
  const s = useSyncExternalStore(subscribe, snapshot, () => "aura|dark");
  const [design, pref] = s.split("|") as [Design, ThemePref];
  const dark = design === "classic" || pref === "dark" || (pref === "auto" && !systemLight());
  return { design, pref, dark, setDesign, setThemePref, toggleTheme: () => setThemePref(dark ? "light" : "dark") };
}
