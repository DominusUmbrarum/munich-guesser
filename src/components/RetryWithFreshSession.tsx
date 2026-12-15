"use client";
import { useEffect } from "react";
import { sessionCookieStale, writeSessionCookie } from "@/lib/sessionCookie";
import { supabase } from "@/lib/supabase";

/**
 * Auf der 404-Seite: War das Session-Cookie abgelaufen (Token gilt nur eine Stunde), aber im Browser ist man noch
 * angemeldet, Token erneuern und die Seite einmal neu laden. Passiert auf jeder 404-Adresse gleich.
 */
export function RetryWithFreshSession() {
  useEffect(() => {
    if (!sessionCookieStale()) return;
    const key = `eship-404-retry:${location.pathname}`;
    try {
      const last = Number(sessionStorage.getItem(key) ?? 0);
      if (Date.now() - last < 60_000) return; // höchstens einmal pro Minute, keine Schleife
    } catch {
      return;
    }
    supabase()
      .auth.getSession()
      .then(({ data }) => {
        if (!data.session) return;
        writeSessionCookie(data.session);
        if (sessionCookieStale()) return;
        sessionStorage.setItem(key, String(Date.now()));
        location.reload();
      })
      .catch(() => {});
  }, []);
  return null;
}
