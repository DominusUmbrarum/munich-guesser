"use client";
import { useEffect, useRef } from "react";
import { FORCE_RELOAD } from "./forceReload";
import { MODEL_CACHE } from "./speech/config";

const MY_VERSION = process.env.NEXT_PUBLIC_BUILD_ID ?? "dev";
const PARAM = "_v";

/** Hartes Neuladen: Browser-Caches leeren (außer dem Sprachmodell, das ändert sich mit einem App-Update nicht) und die Seite mit neuer Adresse holen (umgeht zwischengespeichertes HTML). */
async function hardReload(version: string) {
  try {
    if ("caches" in window) await Promise.all((await caches.keys()).filter((k) => k !== MODEL_CACHE).map((k) => caches.delete(k)));
  } catch {}
  const url = new URL(location.href);
  url.searchParams.set(PARAM, version);
  location.replace(url.toString());
}

/**
 * Lädt die Seite neu, sobald der Server eine neuere Version ausliefert (Tab wird sichtbar oder alle 5 Min.).
 * `busy` = Lernrunde/Quiz/Klausur offen: dann erst nach deren Ende neu laden.
 * Meldet der Server ein anderes FORCE_RELOAD, wird sofort hart neu geladen, auch wenn gerade etwas offen ist.
 */
export function useAutoUpdate(busy: boolean) {
  const stale = useRef<string | null>(null);
  const busyRef = useRef(busy);
  busyRef.current = busy;

  useEffect(() => {
    // Marker vom harten Neuladen wieder aus der Adresse nehmen
    const url = new URL(location.href);
    if (url.searchParams.has(PARAM)) {
      url.searchParams.delete(PARAM);
      history.replaceState(history.state, "", url.pathname + url.search + url.hash);
    }
    if (MY_VERSION === "dev") return;
    const reloadIfIdle = () => {
      if (stale.current && !busyRef.current) hardReload(stale.current);
    };
    const check = async () => {
      try {
        const r = await fetch("/api/version", { cache: "no-store" });
        const { version, force } = (await r.json()) as { version?: string; force?: string };
        if (version && version !== MY_VERSION) stale.current = version;
        if (force && force !== FORCE_RELOAD) return hardReload(version ?? force);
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
    if (!busy && stale.current) hardReload(stale.current);
  }, [busy]);
}
