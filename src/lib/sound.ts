"use client";
import { Howl, Howler } from "howler";

export type SoundName =
  "click" | "pin" | "tick" | "good" | "perfect" | "win" | "lose";

const NAMES: SoundName[] = ["click", "pin", "tick", "good", "perfect", "win", "lose"];
const STORAGE_KEY = "eship-sound";

export type SoundSettings = { volume: number; muted: boolean };

let howls: Partial<Record<SoundName, Howl>> | null = null;
let settings: SoundSettings = { volume: 0.7, muted: false };
const listeners = new Set<() => void>();

function init() {
  if (howls || typeof window === "undefined") return;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (saved && typeof saved.volume === "number") {
      settings = { volume: Math.min(1, Math.max(0, saved.volume)), muted: !!saved.muted };
    }
  } catch {}
  howls = {};
  for (const n of NAMES) howls[n] = new Howl({ src: [`/sounds/${n}.mp3`], preload: true });
  apply();
}

function apply() {
  Howler.volume(settings.volume);
  Howler.mute(settings.muted);
}

export function play(name: SoundName, opts: { rate?: number; volume?: number } = {}) {
  init();
  const h = howls?.[name];
  if (!h || settings.muted) return;
  const id = h.play();
  if (opts.rate) h.rate(opts.rate, id);
  if (opts.volume !== undefined) h.volume(opts.volume, id);
}

export function getSoundSettings(): SoundSettings {
  init();
  return settings;
}

export function updateSoundSettings(patch: Partial<SoundSettings>) {
  init();
  settings = { ...settings, ...patch };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {}
  apply();
  listeners.forEach((l) => l());
}

export function subscribeSound(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
