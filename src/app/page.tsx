"use client";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Atmosphere } from "@/components/Atmosphere";
import { App } from "@/components/App";
import { AddEmail } from "@/components/AddEmail";
import { ChooseUsername } from "@/components/ChooseUsername";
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
  // Nutzername aus flash_accounts (für uid): username null = noch keiner, "?" = nicht ladbar
  const [account, setAccount] = useState<{ uid: string; username: string | null } | null>(null);
  const classic = useDesign().design === "classic";

  useEffect(() => {
    // Links aus E-Mails (Bestätigung, Passwort zurücksetzen) kommen mit Infos im #-Teil der Adresse.
    // Vor dem Start des Supabase-Clients lesen, der entfernt sie danach.
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    if (hash.get("type") === "recovery") setRecovery(true);
    try {
      if (sessionStorage.getItem("eship-skip-email") === "1") setSkipEmail(true);
    } catch {}
    const errCode = hash.get("error_code") ?? query.get("error_code") ?? "";
    if (hash.get("error") || query.get("error") || errCode) {
      // Fehler aus einem E-Mail-Link (abgelaufen) oder vom Anmelden mit Google (abgebrochen o. ä.)
      setLinkError(
        errCode === "otp_expired"
          ? "Der Link aus der E-Mail ist abgelaufen oder wurde schon benutzt. Bitte fordere einen neuen an."
          : "Die Anmeldung hat nicht geklappt oder wurde abgebrochen. Bitte nochmal versuchen.",
      );
      history.replaceState(null, "", window.location.pathname);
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

  const uid = auth?.user.id;
  useEffect(() => {
    if (!uid) return;
    let alive = true;
    supabase()
      .from("flash_accounts")
      .select("username")
      .eq("user_id", uid)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!alive) return;
        // Bei Fehler (z. B. offline) nicht blockieren: "?" heißt „unbekannt“, die App startet trotzdem
        setAccount({ uid, username: error ? "?" : typeof data?.username === "string" ? data.username : null });
      });
    return () => {
      alive = false;
    };
  }, [uid]);

  const legacy = isLegacyEmail(auth?.user.email);
  const accountLoading = !!auth && !recovery && !legacy && account?.uid !== auth.user.id;
  if ((loading || accountLoading) && classic) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <CityBackdrop />
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }} className="text-5xl">
          🚀
        </motion.div>
      </div>
    );
  }
  if (loading || accountLoading) {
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
  const own = account?.uid === auth.user.id && account.username && account.username !== "?" ? account.username : null;
  const name = own ?? (typeof auth.user.user_metadata?.username === "string" ? auth.user.user_metadata.username : String(auth.user.email ?? "").split("@")[0]);
  if (!legacy && account?.uid === auth.user.id && account.username === null) {
    // z. B. erste Anmeldung mit Google: Nutzername ist Pflicht
    const ids = auth.user.identities ?? [];
    const fresh = Date.now() - new Date(auth.user.created_at).getTime() < 55 * 60_000;
    const canDiscard = fresh && ids.length > 0 && ids.every((i) => i.provider === "google");
    const needsPassword = !ids.some((i) => i.provider === "email");
    return <ChooseUsername email={auth.user.email ?? ""} needsPassword={needsPassword} canDiscard={canDiscard} onDone={(u) => setAccount({ uid: auth.user.id, username: u })} />;
  }
  if (legacy && !skipEmail) {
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
