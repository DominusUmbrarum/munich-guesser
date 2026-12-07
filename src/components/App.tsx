"use client";
import { useCallback, useEffect, useState } from "react";
import { Home } from "@/components/Home";
import { Study, type Session } from "@/components/Study";
import { dayKey } from "@/lib/srs";
import { useStudyStore } from "@/lib/store";
import { supabase } from "@/lib/supabase";

export function App({ uid, name }: { uid: string; name: string }) {
  const { states, daily, status, record } = useStudyStore(uid);
  const [session, setSession] = useState<Session | null>(null);
  const extraKey = `eship-extra:${uid}:${dayKey()}`;
  const [extra, setExtra] = useState(0);
  const [, setTick] = useState(0);

  useEffect(() => {
    setExtra(Number(localStorage.getItem(extraKey)) || 0);
  }, [extraKey]);

  const addExtra = useCallback(
    (n: number) =>
      setExtra((e) => {
        const v = e + n;
        try {
          localStorage.setItem(extraKey, String(v));
        } catch {}
        return v;
      }),
    [extraKey],
  );

  // Übersicht aktuell halten (Fälligkeiten, Tageswechsel)
  useEffect(() => {
    const iv = setInterval(() => setTick((t) => t + 1), 60_000);
    return () => clearInterval(iv);
  }, []);

  return (
    <>
      <Home
        username={name}
        states={states}
        daily={daily}
        status={status}
        extra={extra}
        onStart={setSession}
        onSignOut={() => supabase().auth.signOut()}
      />
      {session && (
        <Study session={session} states={states} record={record} extra={extra} addExtra={addExtra} onClose={() => setSession(null)} />
      )}
    </>
  );
}
