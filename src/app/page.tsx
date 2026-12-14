"use client";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Atmosphere } from "@/components/Atmosphere";
import { App } from "@/components/App";
import { AddEmail } from "@/components/AddEmail";
import { LoginAny } from "@/components/LoginAny";
import { CityBackdrop } from "@/components/classic/CityBackdrop";
import { useDesign } from "@/lib/design";
import { supabase } from "@/lib/supabase";
import { isLegacyEmail } from "@/lib/validate";

export default function Page() {
  const [loading, setLoading] = useState(true);
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const [recovery, setRecovery] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [skipEmail, setSkipEmail] = useState(false);
  const classic = useDesign().design === "classic";

  useEffect(() => {
    // Links aus E-Mails (Bestätigung, Passwort zurücksetzen) kommen mit Infos im #-Teil der Adresse.
    // Vor dem Start des Supabase-Clients lesen, der entfernt sie danach.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    if (hash.get("type") === "recovery") setRecovery(true);
    try {
      if (sessionStorage.getItem("eship-skip-email") === "1") setSkipEmail(true);
    } catch {}
    if (hash.get("error") || hash.get("error_code")) {
      setLinkError("Der Link aus der E-Mail ist abgelaufen oder wurde schon benutzt. Bitte fordere einen neuen an.");
      history.replaceState(null, "", window.location.pathname + window.location.search);
    }
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setAuth(data.session);
      setLoading(false);
    });
    const { data: sub } = sb.auth.onAuthStateChange((e, s) => {
      if (e === "PASSWORD_RECOVERY") setRecovery(true);
      setAuth(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (loading && classic) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <CityBackdrop />
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }} className="text-5xl">
          🚀
        </motion.div>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <Atmosphere />
        <motion.div
          aria-label="lädt"
          role="status"
          animate={{ scale: [1, 1.5, 1], opacity: [0.5, 1, 0.5] }}
          transition={{ repeat: Infinity, duration: 1.8, ease: "easeInOut" }}
          className="h-3 w-3 rounded-full bg-ink shadow-[0_0_30px_rgb(var(--ink)/0.7)]"
        />
      </div>
    );
  }
  if (!auth) return <LoginAny error={linkError} />;
  if (recovery) return <LoginAny mode="recovery" onRecovered={() => setRecovery(false)} />;
  const name = typeof auth.user.user_metadata?.username === "string" ? auth.user.user_metadata.username : String(auth.user.email ?? "").split("@")[0];
  if (isLegacyEmail(auth.user.email) && !skipEmail) {
    const skip = () => {
      try {
        sessionStorage.setItem("eship-skip-email", "1");
      } catch {}
      setSkipEmail(true);
    };
    return <AddEmail username={name} pending={auth.user.new_email ?? null} onSkip={skip} />;
  }
  return <App key={auth.user.id} uid={auth.user.id} name={name} createdAt={auth.user.created_at} />;
}
