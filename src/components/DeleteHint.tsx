"use client";
import { useEffect, useState } from "react";

const KEY = "eship-delete-hint-v1";

/** Dieses Gerät ohne Maus (Handy/Tablet)? Dann löscht man per langem Drücken, sonst per Rechtsklick. */
function isTouch() {
  return typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
}

/**
 * Einmaliger Hinweis (pro Gerät) im Lernmodus: wie man Karten löscht – auf diesem und auf anderen Geräten.
 * Gilt auch für Nutzer, die schon länger Karteikarten lernen.
 */
export function DeleteHint({ classic = false }: { classic?: boolean }) {
  const [show, setShow] = useState(false);
  const [touch, setTouch] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(KEY)) return;
    } catch {
      /* ohne Speicher: Hinweis trotzdem zeigen */
    }
    setTouch(isTouch());
    setShow(true);
  }, []);

  if (!show) return null;

  const close = () => {
    setShow(false);
    try {
      localStorage.setItem(KEY, "1");
    } catch {
      /* egal */
    }
  };

  const here = touch ? "Karte etwa eine Sekunde gedrückt halten" : "Rechtsklick auf die Karte (Mac: mit zwei Fingern tippen)";
  const other = touch ? "Rechtsklick auf die Karte (Mac: zwei Finger)" : "Karte etwa eine Sekunde gedrückt halten";

  return (
    <div
      role="note"
      className={
        classic
          ? "relative mx-auto mt-3 w-full max-w-3xl px-4"
          : "relative mx-auto mt-3 w-full max-w-3xl px-4"
      }
    >
      <div
        className={
          classic
            ? "rounded-2xl bg-white/10 p-3 text-sm font-bold leading-snug text-white/90"
            : "glass-btn rounded-2xl p-3 text-sm leading-snug text-ink/85"
        }
      >
        <div className={classic ? "font-display text-base font-extrabold text-brezn" : "font-medium text-ink"}>Karten löschen</div>
        <ul className="mt-1 space-y-0.5">
          <li>
            <b>Auf diesem Gerät:</b> {here}.
          </li>
          <li>
            <b>Auf anderen Geräten:</b> {other}.
          </li>
        </ul>
        <p className={classic ? "mt-1 text-white/70" : "mt-1 text-ink/60"}>
          Gelöschte Karten sind nur für dich ausgeblendet – bei allen anderen bleiben sie.
        </p>
        <button
          onClick={close}
          className={
            classic
              ? "mt-2 rounded-full bg-brezn px-4 py-1.5 font-extrabold text-night active:scale-95"
              : "mt-2 rounded-full bg-fg/10 px-4 py-1.5 font-medium text-ink transition hover:bg-fg/15 active:scale-95"
          }
        >
          Verstanden
        </button>
      </div>
    </div>
  );
}
