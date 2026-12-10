"use client";
import { useDesign } from "@/lib/design";
import { Login } from "./Login";
import { Login as ClassicLogin } from "./classic/Login";

/** Anmeldung im gewählten Design. */
export function LoginAny() {
  return useDesign().design === "classic" ? <ClassicLogin /> : <Login />;
}
