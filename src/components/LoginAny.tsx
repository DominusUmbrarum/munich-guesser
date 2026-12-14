"use client";
import { useDesign } from "@/lib/design";
import type { AuthMode } from "@/lib/useAuthForm";
import { Login } from "./Login";
import { Login as ClassicLogin } from "./classic/Login";

type Props = { mode?: AuthMode; error?: string; onRecovered?: () => void };

/** Anmeldung im gewählten Design. */
export function LoginAny(props: Props) {
  return useDesign().design === "classic" ? <ClassicLogin {...props} /> : <Login {...props} />;
}
