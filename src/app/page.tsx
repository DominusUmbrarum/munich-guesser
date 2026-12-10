"use client";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { Atmosphere } from "@/components/Atmosphere";
import { App } from "@/components/App";
import { LoginAny } from "@/components/LoginAny";
import { CityBackdrop } from "@/components/classic/CityBackdrop";
import { useDesign } from "@/lib/design";
import { supabase } from "@/lib/supabase";

export default function Page() {
  const [loading, setLoading] = useState(true);
  const [auth, setAuth] = useState<AuthSession | null>(null);
  const classic = useDesign().design === "classic";

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setAuth(data.session);
      setLoading(false);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setAuth(s));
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
  if (!auth) return <LoginAny />;
  return <App key={auth.user.id} uid={auth.user.id} name={String(auth.user.email ?? "").split("@")[0]} createdAt={auth.user.created_at} />;
}
