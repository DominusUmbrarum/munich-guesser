"use client";
import { useEffect, useRef } from "react";

const MY_VERSION = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";

/**
 * Lädt die Seite neu, sobald der Server eine neuere Version ausliefert (Tab wird sichtbar oder alle 5 Min.).
 * `busy` = Lernrunde/Quiz/Klausur offen: dann erst nach deren Ende neu laden.
 */
export function useAutoUpdate(busy: boolean) {
  const stale = useRef(false);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    if (MY_VERSION === "dev") return;
    const reloadIfIdle = () => {
      if (stale.current && !busyRef.current) location.reload();
    };
    const check = async () => {
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { version } = (await r.json()) as { version?: string };
        if (version && version !== MY_VERSION) stale.current = true;
      } catch {}
      reloadIfIdle();
    };
    const onVisible = () => document.visibilityState === "visible" && check();
    check();
    const iv = setInterval(check, 5 * 60_000);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearInterval(iv);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  useEffect(() => {
    if (!busy && stale.current) location.reload();
  }, [busy]);
}
