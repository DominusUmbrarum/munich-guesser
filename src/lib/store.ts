"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { clearFlag, pickFlag, type Flag, type FlagCat, type FlagColor, type FlagRef } from "./flags";
import type { QStat } from "./questions";
import { newState, type CardState } from "./srs";
import { supabase } from "./supabase";

export type Daily = { reviews: number; correct: number; quiz?: number };
type Local = {
  states: Record<string, CardState>;
  daily: Record<string, Daily>;
  dirtyCards: string[];
  dirtyDays: string[];
  quiz: Record<string, QStat>;
  dirtyQuiz: string[];
  flags: Record<string, Flag>;
  dirtyFlags: string[];
};
export type SyncStatus = "loading" | "synced" | "pending" | "offline";

const key = (uid: string) => `eship:${uid}`;
const empty = (): Local => ({ states: {}, daily: {}, dirtyCards: [], dirtyDays: [], quiz: {}, dirtyQuiz: [], flags: {}, dirtyFlags: [] });
/** Markierungen liegen mit in flash_card_states, unter `q:flag:<c|q>:<ID>` (ohne ok/bad zählen sie nirgends mit). */
const FLAG_ROW = "q:flag:";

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
  const [quiz, setQuiz] = useState<Record<string, QStat>>({});
  const [flags, setFlags] = useState<Record<string, Flag>>({});
  const [status, setStatus] = useState<SyncStatus>("loading");
  const flushing = useRef(false);
  const flushRef = useRef<() => void>(() => {});

  const persist = useCallback(() => {
    try {
      localStorage.setItem(key(uid), JSON.stringify(local.current));
    } catch {}
    setStates({ ...local.current.states });
    setDaily({ ...local.current.daily });
    setQuiz({ ...local.current.quiz });
    setFlags({ ...local.current.flags });
  }, [uid]);

  const flush = useCallback(async () => {
    const l = local.current;
    if (flushing.current) return;
    if (!l.dirtyCards.length && !l.dirtyDays.length && !l.dirtyQuiz.length && !l.dirtyFlags.length) return setStatus("synced");
    flushing.current = true;
    const cardIds = [...l.dirtyCards];
    const days = [...l.dirtyDays];
    const qIds = [...l.dirtyQuiz];
    const sentQ = new Map(qIds.map((id) => [id, l.quiz[id].updated]));
    const fIds = [...l.dirtyFlags];
    const sentF = new Map(fIds.map((id) => [id, l.flags[id].updated]));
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
      if (qIds.length) {
        const rows = qIds.map((id) => ({
          user_id: uid,
          card_id: `q:${id}`,
          state: l.quiz[id],
          updated_at: new Date(l.quiz[id].updated).toISOString(),
        }));
        const { error } = await sb.from("flash_card_states").upsert(rows);
        if (error) throw error;
      }
      if (fIds.length) {
        const rows = fIds.map((id) => ({
          user_id: uid,
          card_id: FLAG_ROW + id,
          state: l.flags[id],
          updated_at: new Date(l.flags[id].updated).toISOString(),
        }));
        const { error } = await sb.from("flash_card_states").upsert(rows);
        if (error) throw error;
      }
      if (days.length) {
        const rows = days.map((day) => {
          const { quiz, ...d } = l.daily[day];
          return { user_id: uid, day, ...d, ...(quiz !== undefined ? { quiz_reviews: quiz } : {}) };
        });
        const { error } = await sb.from("flash_daily").upsert(rows);
        if (error) throw error;
      }
      // Was während des Hochladens neu beantwortet wurde, bleibt markiert.
      l.dirtyCards = l.dirtyCards.filter((id) => sentAt.get(id) !== l.states[id].updated);
      l.dirtyDays = l.dirtyDays.filter((d) => sentReviews.get(d) !== l.daily[d].reviews);
      l.dirtyQuiz = l.dirtyQuiz.filter((id) => sentQ.get(id) !== l.quiz[id].updated);
      l.dirtyFlags = l.dirtyFlags.filter((id) => sentF.get(id) !== l.flags[id].updated);
      persist();
      const open = l.dirtyCards.length || l.dirtyDays.length || l.dirtyQuiz.length || l.dirtyFlags.length;
      setStatus(open ? "pending" : "synced");
      if (open) setTimeout(() => flushRef.current(), 500);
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
          sb.from("flash_daily").select("day, reviews, correct, quiz_reviews").eq("user_id", uid),
        ]);
        if (cardsRes.error) throw cardsRes.error;
        if (daysRes.error) throw daysRes.error;
        if (!alive) return;
        const l = local.current;
        for (const row of cardsRes.data as { card_id: string; state: CardState | QStat }[]) {
          if (row.card_id.startsWith(FLAG_ROW)) {
            const id = row.card_id.slice(FLAG_ROW.length);
            const theirs = row.state as unknown as Flag;
            const mine = l.flags[id];
            if (!mine || theirs.updated > mine.updated) {
              l.flags[id] = theirs;
              l.dirtyFlags = l.dirtyFlags.filter((x) => x !== id);
            } else if (mine.updated > theirs.updated && !l.dirtyFlags.includes(id)) l.dirtyFlags.push(id);
            continue;
          }
          if (row.card_id.startsWith("q:")) {
            const id = row.card_id.slice(2);
            const theirs = row.state as QStat;
            const mine = l.quiz[id];
            if (!mine || theirs.updated > mine.updated) {
              l.quiz[id] = theirs;
              l.dirtyQuiz = l.dirtyQuiz.filter((x) => x !== id);
            } else if (mine.updated > theirs.updated && !l.dirtyQuiz.includes(id)) l.dirtyQuiz.push(id);
            continue;
          }
          const cs = row.state as CardState;
          const mine = l.states[row.card_id];
          if (!mine || cs.updated > mine.updated) {
            l.states[row.card_id] = cs;
            l.dirtyCards = l.dirtyCards.filter((x) => x !== row.card_id);
          } else if (mine.updated > cs.updated && !l.dirtyCards.includes(row.card_id)) {
            l.dirtyCards.push(row.card_id);
          }
        }
        for (const row of daysRes.data as { day: string; reviews: number; correct: number; quiz_reviews?: number }[]) {
          const mine = l.daily[row.day];
          // Zähler: der größere Wert gewinnt (andere Geräte zählen am selben Tag weiter)
          if (!mine || row.reviews >= mine.reviews) l.daily[row.day] = { reviews: row.reviews, correct: row.correct, quiz: row.quiz_reviews ?? 0 };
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
      l.daily[day] = { ...d, reviews: d.reviews + 1, correct: d.correct + (correct ? 1 : 0) };
      if (!l.dirtyDays.includes(day)) l.dirtyDays.push(day);
      persist();
      setStatus("pending");
      flush();
    },
    [persist, flush],
  );

  /** Karte für diesen Nutzer löschen (bleibt als Markierung im Lernstand, damit es sich geräteübergreifend synchronisiert). */
  const removeCard = useCallback(
    (cardId: string) => {
      const l = local.current;
      const prev = l.states[cardId] ?? newState();
      l.states[cardId] = { ...prev, deleted: true, updated: Date.now() };
      if (!l.dirtyCards.includes(cardId)) l.dirtyCards.push(cardId);
      persist();
      setStatus("pending");
      flush();
    },
    [persist, flush],
  );

  /** Antwort auf eine Prüfungsfrage speichern (zählt auch für Tagesserie und Statistik). */
  const recordQuiz = useCallback(
    (qid: string, correct: boolean, day: string, now: number) => {
      const l = local.current;
      const prev = l.quiz[qid] ?? { ok: 0, bad: 0, last: false, updated: 0 };
      l.quiz[qid] = { ok: prev.ok + (correct ? 1 : 0), bad: prev.bad + (correct ? 0 : 1), last: correct, updated: now };
      if (!l.dirtyQuiz.includes(qid)) l.dirtyQuiz.push(qid);
      const d = l.daily[day] ?? { reviews: 0, correct: 0 };
      l.daily[day] = { reviews: d.reviews + 1, correct: d.correct + (correct ? 1 : 0), quiz: (d.quiz ?? 0) + 1 };
      if (!l.dirtyDays.includes(day)) l.dirtyDays.push(day);
      persist();
      setStatus("pending");
      flush();
    },
    [persist, flush],
  );

  /** Karte oder Prüfungsfrage markieren (`pick`) oder die Markierung entfernen (`null`). */
  const setFlag = useCallback(
    (ref: FlagRef, pick: { cat?: FlagCat; color?: FlagColor } | null) => {
      const l = local.current;
      const prev = l.flags[ref];
      const now = Math.max(Date.now(), (prev?.updated ?? 0) + 1);
      l.flags[ref] = pick ? pickFlag(prev, pick, now) : clearFlag(prev, now);
      if (!l.dirtyFlags.includes(ref)) l.dirtyFlags.push(ref);
      persist();
      setStatus("pending");
      flush();
    },
    [persist, flush],
  );

  return { states, daily, quiz, flags, status, record, removeCard, recordQuiz, setFlag, flush };
}
