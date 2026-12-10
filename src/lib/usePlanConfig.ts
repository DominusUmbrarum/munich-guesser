"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_PLAN_CONFIG, applyPlanConfig, normalizeConfig, type PlanConfig } from "./plan";
import { dayKey } from "./srs";
import { supabase } from "./supabase";

const key = (uid: string) => `eship-plan:${uid}`;

function readLocal(uid: string): PlanConfig {
  try {
    const raw = localStorage.getItem(key(uid));
    return raw ? normalizeConfig(JSON.parse(raw)) : DEFAULT_PLAN_CONFIG;
  } catch {
    return DEFAULT_PLAN_CONFIG;
  }
}

/**
 * Persönlicher Lernplan: sofort aus dem Gerät, im Hintergrund mit Supabase (Tabelle flash_settings) abgeglichen.
 * Ohne gespeicherte Einstellungen gilt der Standard (ab Registrierung, Klausur am 16.12.).
 * Fehlt die Tabelle noch oder ist man offline, funktioniert alles lokal weiter. Der Lernstand der Karten wird nie angefasst.
 * Der Plan wird schon beim Rendern übernommen, damit alle Ansichten darunter denselben Stand sehen.
 */
export function usePlanConfig(uid: string, createdAt?: string) {
  const [config, setConfigState] = useState<PlanConfig>(() => (typeof window === "undefined" ? DEFAULT_PLAN_CONFIG : readLocal(uid)));
  const regDay = useMemo(() => {
    const t = createdAt ? Date.parse(createdAt) : NaN;
    return Number.isNaN(t) ? undefined : dayKey(t);
  }, [createdAt]);

  useMemo(() => applyPlanConfig(config, regDay), [config, regDay]);

  const push = useCallback(
    (c: PlanConfig) => {
      Promise.resolve(supabase().from("flash_settings").upsert({ user_id: uid, plan: c, updated_at: new Date(c.updated).toISOString() })).catch(() => {});
    },
    [uid],
  );

  const setConfig = useCallback(
    (next: PlanConfig) => {
      const c = { ...normalizeConfig(next), updated: Date.now() };
      try {
        localStorage.setItem(key(uid), JSON.stringify(c));
      } catch {}
      setConfigState(c);
      push(c);
    },
    [uid, push],
  );

  // Beim Start mit der Cloud abgleichen (neuerer Stand gewinnt)
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { data, error } = await supabase().from("flash_settings").select("plan").eq("user_id", uid).maybeSingle();
        if (error || !alive) return;
        const theirs = data?.plan ? normalizeConfig(data.plan) : null;
        const mine = readLocal(uid);
        if (theirs && theirs.updated > mine.updated) {
          try {
            localStorage.setItem(key(uid), JSON.stringify(theirs));
          } catch {}
          setConfigState(theirs);
        } else if (mine.updated > 0 && (!theirs || mine.updated > theirs.updated)) push(mine);
      } catch {}
    })();
    return () => {
      alive = false;
    };
  }, [uid, push]);

  return { config, setConfig, regDay };
}
