"use client";
import { useSyncExternalStore } from "react";
import { K_THEME } from "./designBoot";

/** Modus des Designs. „auto" folgt dem Gerät. */
export type ThemePref = "dark" | "light" | "auto";

type Snap = { pref: ThemePref };
const listeners = new Set<() => void>();

function read(): Snap {
  let pref: ThemePref = "dark";
  try {
    const t = localStorage.getItem(K_THEME);
    if (t === "light" || t === "auto") pref = t;
  } catch {}
  return { pref };
}

function snapshot(): ThemePref {
  return read().pref;
}

function systemLight(): boolean {
  return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: light)").matches;
}

/** Schreibt den Modus auf <html>, damit CSS ihn sieht (das Skript in layout.tsx tut dasselbe vor dem ersten Bild). */
function apply({ pref }: Snap) {
  const el = document.documentElement;
  const theme = pref === "auto" ? (systemLight() ? "light" : "dark") : pref;
  el.dataset.design = "aura";
  el.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  const color = theme === "light" ? "#E7E8ED" : "#0B0B0D";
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

export function setThemePref(t: ThemePref) {
  try {
    localStorage.setItem(K_THEME, t);
  } catch {}
  sync();
}

/** Aktueller Modus (Hell/Dunkel/Automatisch); reagiert auf Änderungen in diesem und in anderen Tabs. */
export function useDesign() {
  const pref = useSyncExternalStore(subscribe, snapshot, (): ThemePref => "dark");
  const dark = pref === "dark" || (pref === "auto" && !systemLight());
  return { pref, dark, setThemePref, toggleTheme: () => setThemePref(dark ? "light" : "dark") };
}
