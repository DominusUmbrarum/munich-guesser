"use client";
import { useCallback, useEffect, useState } from "react";
import { Exam } from "@/components/Exam";
import { Home } from "@/components/Home";
import { Quiz } from "@/components/Quiz";
import { Study, type Session } from "@/components/Study";
import { Home as ClassicHome } from "@/components/classic/Home";
import { Quiz as ClassicQuiz } from "@/components/classic/Quiz";
import { Study as ClassicStudy } from "@/components/classic/Study";
import { useDesign } from "@/lib/design";
import type { QuizConfig } from "@/lib/questions";
import { examKey, parseExamSave } from "@/lib/exam";
import { dayKey } from "@/lib/srs";
import { useStudyStore } from "@/lib/store";
import { usePlanConfig } from "@/lib/usePlanConfig";
import { supabase } from "@/lib/supabase";
import { syncDeviceCache } from "@/lib/ai/client";
import { useAutoUpdate } from "@/lib/useAutoUpdate";

export function App({ uid, name, createdAt }: { uid: string; name: string; createdAt?: string }) {
  const { config: planConfig, setConfig: setPlanConfig, regDay } = usePlanConfig(uid, createdAt);
  const { states, daily, quiz, status, record, removeCard, recordQuiz } = useStudyStore(uid);
  const classic = useDesign().design === "classic";
  const HomeView = classic ? ClassicHome : Home;
  const QuizView = classic ? ClassicQuiz : Quiz;
  const StudyView = classic ? ClassicStudy : Study;
  const [session, setSession] = useState<Session | null>(null);
  const [typed, setTypedState] = useState(false);
  const [autoRate, setAutoRateState] = useState(true);
  const [quizCfg, setQuizCfg] = useState<QuizConfig | null>(null);
  const [examOpen, setExamOpen] = useState(false);
  const extraKey = `eship-extra:${uid}:${dayKey()}`;
  const [extra, setExtra] = useState(0);
  const [, setTick] = useState(0);
  const [isAdmin, setIsAdmin] = useState(false);
  useAutoUpdate(!!session || !!quizCfg || examOpen);
  // KI-Erklärungen aus dem Gerät-Cache einmalig in die Datenbank übernehmen
  useEffect(() => {
    syncDeviceCache();
  }, [uid]);

  // Die Datenbank sagt, ob dieser Account die Fortschrittsübersicht sehen darf (nur dann erscheint der Link).
  useEffect(() => {
    let alive = true;
    supabase()
      .rpc("flash_is_admin")
      .then(({ data }) => {
        if (alive) setIsAdmin(data === true);
      });
    return () => {
      alive = false;
    };
  }, [uid]);

  useEffect(() => {
    setTypedState(localStorage.getItem("eship-typed") === "1");
    setAutoRateState(localStorage.getItem("eship-autorate") !== "0");
  }, []);
  // Laufende Probeklausur nach Reload direkt wieder öffnen
  useEffect(() => {
    try {
      setExamOpen(parseExamSave(localStorage.getItem(examKey(uid)), Date.now()) !== null);
    } catch {}
  }, [uid]);
  const setAutoRate = useCallback((v: boolean) => {
    setAutoRateState(v);
    try {
      localStorage.setItem("eship-autorate", v ? "1" : "0");
    } catch {}
  }, []);
  const setTyped = useCallback((v: boolean) => {
    setTypedState(v);
    try {
      localStorage.setItem("eship-typed", v ? "1" : "0");
    } catch {}
  }, []);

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
      <HomeView
        uid={uid}
        username={name}
        isAdmin={isAdmin}
        states={states}
        daily={daily}
        status={status}
        extra={extra}
        quiz={quiz}
        typed={typed}
        onTyped={setTyped}
        autoRate={autoRate}
        onAutoRate={setAutoRate}
        onQuiz={setQuizCfg}
        onExam={() => setExamOpen(true)}
        onStart={setSession}
        onSignOut={() => supabase().auth.signOut()}
        planConfig={planConfig}
        regDay={regDay}
        onPlanConfig={setPlanConfig}
      />
      {quizCfg && <QuizView config={quizCfg} stats={quiz} recordQuiz={recordQuiz} onClose={() => setQuizCfg(null)} />}
      {examOpen && <Exam uid={uid} classic={classic} recordQuiz={recordQuiz} onClose={() => setExamOpen(false)} />}
      {session && (
        <StudyView typed={typed} autoRate={autoRate} session={session} states={states} record={record} removeCard={removeCard} extra={extra} addExtra={addExtra} onClose={() => setSession(null)} />
      )}
    </>
  );
}
