"use client";
import { useEffect } from "react";
import { writeSessionCookie } from "@/lib/sessionCookie";
import { supabase } from "@/lib/supabase";

/** Hält das Session-Cookie aktuell (Login, Token-Erneuerung, Logout). Rendert nichts. */
export function SessionCookieSync() {
  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => writeSessionCookie(data.session));
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => writeSessionCookie(s));
    return () => sub.subscription.unsubscribe();
  }, []);
  return null;
}
