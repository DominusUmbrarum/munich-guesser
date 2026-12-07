"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { publicAnonKey, publicSupabaseUrl } from "./config";

let client: SupabaseClient | null = null;

/** Gleiches Supabase-Projekt und gleiche Accounts wie München Guessr. */
export function supabase(): SupabaseClient {
  if (!client) {
    client = createClient(publicSupabaseUrl(), publicAnonKey().key, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: "eship-lernkarten-auth" },
    });
  }
  return client;
}

export function usernameToEmail(username: string): string {
  const domain = process.env.NEXT_PUBLIC_USERNAME_EMAIL_DOMAIN || "users.muenchen-guessr.app";
  return `${username.toLowerCase()}@${domain}`;
}

/** Aufruf der eigenen API-Routen mit dem Supabase-Access-Token. */
export async function api<T>(path: string, body: unknown): Promise<T> {
  const { data } = await supabase().auth.getSession();
  const token = data.session?.access_token;
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
      cache: "no-store",
    });
  } catch {
    throw new Error("Keine Verbindung. Du kannst die Antwort selbst bewerten.");
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error ?? `Fehler ${res.status}`);
  return json as T;
}
