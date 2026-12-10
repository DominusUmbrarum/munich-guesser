"use client";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { CityBackdrop } from "@/components/CityBackdrop";
import { Login } from "@/components/Login";
import { CARDS } from "@/lib/plan";
import { supabase } from "@/lib/supabase";

type Row = {
  username: string;
  cards_started: number;
  cards_learning: number;
  cards_review: number;
  cards_mature: number;
  lapses: number;
  quiz_ok: number;
  quiz_bad: number;
  reviews_total: number;
  reviews_today: number;
  last_active: string | null;
  joined: string;
};

const TOTAL = CARDS.length;
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 100) : 0);

function ago(iso: string | null): string {
  if (!iso) return "noch nie";
  const min = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
  if (min < 2) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  if (min < 60 * 24) return `vor ${Math.round(min / 60)} Std.`;
  return `vor ${Math.round(min / 60 / 24)} Tagen`;
}

function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-2.5 w-full overflow-hidden rounded-full bg-night/10">
      <div className={`h-full rounded-full ${color}`} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col gap-5 p-4 pb-12 pt-[max(env(safe-area-inset-top),1rem)] sm:p-6">
      <CityBackdrop />
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">📊 Fortschritt aller Nutzer</h1>
        <a href="/" className="rounded-full bg-white/10 px-4 py-2 text-sm font-bold transition hover:bg-white/20">
          ← Zurück zu den Karten
        </a>
      </header>
      {children}
    </main>
  );
}

export default function ProgressPage() {
  const [loading, setLoading] = useState(true);
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setAuth(data.session);
      setLoading(false);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setAuth(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!auth) return;
    let alive = true;
    setRows(null);
    setDenied(false);
    // Die Datenbank liefert die Daten nur an den Admin-Account, alle anderen bekommen einen Fehler.
    supabase()
      .rpc("flash_admin_overview")
      .then(({ data, error }) => {
        if (!alive) return;
        if (error || !Array.isArray(data)) setDenied(true);
        else setRows(data as Row[]);
      });
    return () => {
      alive = false;
    };
  }, [auth]);

  if (loading) return <div className="min-h-dvh" />;
  if (!auth) return <Login />;
  if (denied)
    return (
      <Shell>
        <div className="card p-6 text-center">
          <p className="text-xl font-extrabold">Kein Zugriff 🔒</p>
          <p className="mt-1 text-night/60">Diese Seite ist nur für den Admin-Account.</p>
        </div>
      </Shell>
    );
  if (!rows)
    return (
      <Shell>
        <p className="text-white/70">lädt…</p>
      </Shell>
    );

  const active = rows.filter((r) => r.reviews_today > 0).length;
  return (
    <Shell>
      <p className="text-sm font-bold text-white/70">
        {rows.length} Nutzer · {active} heute aktiv · {TOTAL} Karten insgesamt
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        {rows.map((r) => {
          const quizTotal = r.quiz_ok + r.quiz_bad;
          return (
            <section key={r.username} className="card space-y-3 p-5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="truncate font-display text-xl font-extrabold">{r.username}</h2>
                <span className="shrink-0 text-xs font-bold text-night/50">aktiv: {ago(r.last_active)}</span>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-sm font-extrabold">
                  <span>Karten angefangen</span>
                  <span>
                    {r.cards_started} / {TOTAL} ({pct(r.cards_started, TOTAL)} %)
                  </span>
                </div>
                <Bar value={pct(r.cards_started, TOTAL)} color="bg-isar" />
                <p className="mt-1 text-xs font-bold text-night/60">
                  {r.cards_review} im Wiederholen · {r.cards_learning} im Lernen · {r.cards_mature} sicher (Intervall ≥ 21 Tage) · {r.lapses} Mal vergessen
                </p>
              </div>

              <div>
                <div className="mb-1 flex justify-between text-sm font-extrabold">
                  <span>Quiz</span>
                  <span>{quizTotal ? `${r.quiz_ok} von ${quizTotal} richtig (${pct(r.quiz_ok, quizTotal)} %)` : "noch nicht gespielt"}</span>
                </div>
                <Bar value={pct(r.quiz_ok, quizTotal)} color="bg-wiesn" />
              </div>

              <p className="text-xs font-bold text-night/60">
                Heute {r.reviews_today} Antworten · insgesamt {r.reviews_total} · dabei seit {new Date(r.joined).toLocaleDateString("de-DE")}
              </p>
            </section>
          );
        })}
      </div>
    </Shell>
  );
}
