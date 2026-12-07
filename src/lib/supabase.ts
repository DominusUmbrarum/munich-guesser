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
