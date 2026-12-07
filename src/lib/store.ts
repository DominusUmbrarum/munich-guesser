"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CardState } from "./srs";
import { supabase } from "./supabase";

export type Daily = { reviews: number; correct: number };
type Local = {
  states: Record<string, CardState>;
  daily: Record<string, Daily>;
  dirtyCards: string[];
  dirtyDays: string[];
};
export type SyncStatus = "loading" | "synced" | "pending" | "offline";

const key = (uid: string) => `eship:${uid}`;
const empty = (): Local => ({ states: {}, daily: {}, dirtyCards: [], dirtyDays: [] });

function readLocal(uid: string): Local {
  try {
    return { ...empty(), ...(JSON.parse(localStorage.getItem(key(uid)) ?? "null") ?? {}) };
  } catch {
    return empty();
  }
}

/**
 * Lernstand: sofort aus dem Gerät (localStorage), im Hintergrund mit Supabase abgeglichen.
 * So klappt Lernen auch offline, und Handy und Laptop teilen sich denselben Stand.
 */
export function useStudyStore(uid: string) {
  const local = useRef<Local>(empty());
  const [states, setStates] = useState<Record<string, CardState>>({});
  const [daily, setDaily] = useState<Record<string, Daily>>({});
  const [status, setStatus] = useState<SyncStatus>("loading");
  const flushing = useRef(false);
  const flushRef = useRef<() => void>(() => {});

  const persist = useCallback(() => {
    try {
      localStorage.setItem(key(uid), JSON.stringify(local.current));
    } catch {}
    setStates({ ...local.current.states });
    setDaily({ ...local.current.daily });
  }, [uid]);

  const flush = useCallback(async () => {
    const l = local.current;
    if (flushing.current) return;
    if (!l.dirtyCards.length && !l.dirtyDays.length) return setStatus("synced");
    flushing.current = true;
    const cardIds = [...l.dirtyCards];
    const days = [...l.dirtyDays];
    const sentAt = new Map(cardIds.map((id) => [id, l.states[id].updated]));
    const sentReviews = new Map(days.map((d) => [d, l.daily[d].reviews]));
    try {
      const sb = supabase();
      if (cardIds.length) {
        const rows = cardIds.map((id) => ({
          user_id: uid,
          card_id: id,
          state: l.states[id],
          updated_at: new Date(l.states[id].updated).toISOString(),
        }));
        const { error } = await sb.from("flash_card_states").upsert(rows);
        if (error) throw error;
      }
      if (days.length) {
        const rows = days.map((day) => ({ user_id: uid, day, ...l.daily[day] }));
        const { error } = await sb.from("flash_daily").upsert(rows);
        if (error) throw error;
      }
      // Was während des Hochladens neu beantwortet wurde, bleibt markiert.
      l.dirtyCards = l.dirtyCards.filter((id) => sentAt.get(id) !== l.states[id].updated);
      l.dirtyDays = l.dirtyDays.filter((d) => sentReviews.get(d) !== l.daily[d].reviews);
      persist();
      setStatus(l.dirtyCards.length || l.dirtyDays.length ? "pending" : "synced");
      if (l.dirtyCards.length || l.dirtyDays.length) setTimeout(() => flushRef.current(), 500);
    } catch {
      setStatus("offline");
    } finally {
      flushing.current = false;
    }
  }, [uid, persist]);
  flushRef.current = flush;

  // Laden + Zusammenführen
  useEffect(() => {
    local.current = readLocal(uid);
    persist();
    let alive = true;
    (async () => {
      try {
        const sb = supabase();
        const [cardsRes, daysRes] = await Promise.all([
          sb.from("flash_card_states").select("card_id, state").eq("user_id", uid),
          sb.from("flash_daily").select("day, reviews, correct").eq("user_id", uid),
        ]);
        if (cardsRes.error) throw cardsRes.error;
        if (daysRes.error) throw daysRes.error;
        if (!alive) return;
        const l = local.current;
        for (const row of cardsRes.data as { card_id: string; state: CardState }[]) {
          const mine = l.states[row.card_id];
          if (!mine || row.state.updated > mine.updated) {
            l.states[row.card_id] = row.state;
            l.dirtyCards = l.dirtyCards.filter((x) => x !== row.card_id);
          } else if (mine.updated > row.state.updated && !l.dirtyCards.includes(row.card_id)) {
            l.dirtyCards.push(row.card_id);
          }
        }
        for (const row of daysRes.data as ({ day: string } & Daily)[]) {
          const mine = l.daily[row.day];
          // Zähler: der größere Wert gewinnt (andere Geräte zählen am selben Tag weiter)
          if (!mine || row.reviews >= mine.reviews) l.daily[row.day] = { reviews: row.reviews, correct: row.correct };
          else if (!l.dirtyDays.includes(row.day)) l.dirtyDays.push(row.day);
        }
        persist();
        setStatus("synced");
        flush();
      } catch {
        if (alive) setStatus("offline");
      }
    })();
    const retry = () => flush();
    window.addEventListener("online", retry);
    const iv = setInterval(retry, 30_000);
    return () => {
      alive = false;
      window.removeEventListener("online", retry);
      clearInterval(iv);
    };
  }, [uid, persist, flush]);

  /** Antwort speichern. `cardState` = null bei Extra-Runden (zählt nur für die Statistik). */
  const record = useCallback(
    (cardId: string, cardState: CardState | null, correct: boolean, day: string) => {
      const l = local.current;
      if (cardState) {
        l.states[cardId] = cardState;
        if (!l.dirtyCards.includes(cardId)) l.dirtyCards.push(cardId);
      }
      const d = l.daily[day] ?? { reviews: 0, correct: 0 };
      l.daily[day] = { reviews: d.reviews + 1, correct: d.correct + (correct ? 1 : 0) };
      if (!l.dirtyDays.includes(day)) l.dirtyDays.push(day);
      persist();
      setStatus("pending");
      flush();
    },
    [persist, flush],
  );

  return { states, daily, status, record, flush };
}
