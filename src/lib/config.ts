import { DEFAULT_SUPABASE_ANON_KEY, DEFAULT_SUPABASE_URL } from "./defaults";

export function cleanValue(v: string | undefined): string {
  return (v ?? "").replace(/[\r\n]/g, "").trim().replace(/^["']+|["']+$/g, "").trim();
}

const looksLikeJwt = (k: string) => /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(k);

/** Muss die Variablen wörtlich lesen, damit Next sie beim Build einsetzt. */
export function publicSupabaseUrl(): string {
  const v = cleanValue(process.env.NEXT_PUBLIC_SUPABASE_URL).replace(/\/+$/, "");
  return /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(v) ? v : DEFAULT_SUPABASE_URL;
}

export function publicAnonKey(): { key: string; source: "env" | "fallback" } {
  const v = cleanValue(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  return looksLikeJwt(v) ? { key: v, source: "env" } : { key: DEFAULT_SUPABASE_ANON_KEY, source: "fallback" };
}
