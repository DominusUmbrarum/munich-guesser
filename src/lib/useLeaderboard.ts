"use client";
import { useCallback, useEffect, useState } from "react";
import type { LbRow } from "./leaderboard";
import { supabase } from "./supabase";

const POLL_MS = 30_000;

/**
 * Lädt die Bestenliste und hält sie aktuell: alle 30 s (solange der Tab sichtbar ist),
 * beim Zurückkehren in den Tab und sofort, wenn sich `refreshKey` ändert (eigene Antworten).
 */
export function useLeaderboard(uid: string, refreshKey: number) {
  const [rows, setRows] = useState<LbRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    const { data, error } = await supabase().rpc("flash_leaderboard");
    if (error || !Array.isArray(data)) return setFailed(true);
    setFailed(false);
    setRows(data as LbRow[]);
    setNow(Date.now());
  }, []);

  useEffect(() => {
    let alive = true;
    const run = () => {
      if (alive && document.visibilityState === "visible") void load();
    };
    run();
    const iv = setInterval(run, POLL_MS);
    document.addEventListener("visibilitychange", run);
    return () => {
      alive = false;
      clearInterval(iv);
      document.removeEventListener("visibilitychange", run);
    };
  }, [uid, load]);

  // Eigene Antworten sofort in der Liste sehen (kurz warten, bis der Speicherstand oben ist).
  useEffect(() => {
    if (!refreshKey) return;
    const t = setTimeout(() => void load(), 1500);
    return () => clearTimeout(t);
  }, [refreshKey, load]);

  const setHidden = useCallback(
    async (hidden: boolean) => {
      setRows((rs) => rs && rs.map((r) => (r.is_me ? { ...r, hidden } : r)));
      const { error } = await supabase().from("flash_profile").upsert({ user_id: uid, hidden, updated_at: new Date().toISOString() });
      await load();
      return !error;
    },
    [uid, load],
  );

  return { rows, failed, now, setHidden };
}
