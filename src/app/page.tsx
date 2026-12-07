"use client";
import type { Session as AuthSession } from "@supabase/supabase-js";
import { motion } from "framer-motion";
import { useEffect, useState } from "react";
import { CityBackdrop } from "@/components/CityBackdrop";
import { App } from "@/components/App";
import { Login } from "@/components/Login";
import { supabase } from "@/lib/supabase";

export default function Page() {
  const [loading, setLoading] = useState(true);
  const [auth, setAuth] = useState<AuthSession | null>(null);

  useEffect(() => {
    const sb = supabase();
    sb.auth.getSession().then(({ data }) => {
      setAuth(data.session);
      setLoading(false);
    });
    const { data: sub } = sb.auth.onAuthStateChange((_e, s) => setAuth(s));
    return () => sub.subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <CityBackdrop />
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: "linear" }} className="text-5xl">
          🚀
        </motion.div>
      </div>
    );
  }
  if (!auth) return <Login />;
  return <App key={auth.user.id} uid={auth.user.id} name={String(auth.user.email ?? "").split("@")[0]} />;
}
