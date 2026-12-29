"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

let guest: SupabaseClient | null = null;
let admin: SupabaseClient | null = null;

// Guests and the TV admin keep separate sessions (different storage keys), so
// the same browser can be the TV and a phone without one logging the other out.
export function guestClient(): SupabaseClient {
  guest ??= createClient(url, key, {
    auth: { storageKey: "kp-guest", persistSession: true, autoRefreshToken: true },
  });
  return guest;
}

export function adminClient(): SupabaseClient {
  admin ??= createClient(url, key, {
    auth: { storageKey: "kp-admin", persistSession: true, autoRefreshToken: true },
  });
  return admin;
}

/** Turns a Supabase/PostgREST error into the Portuguese message raised by the DB. */
export function errorMessage(error: unknown, fallback = "Algo deu errado. Tente de novo."): string {
  if (error && typeof error === "object" && "message" in error) {
    const msg = String((error as { message: unknown }).message);
    if (msg && !/fetch|network|JWT|PGRST/i.test(msg)) return msg;
  }
  return fallback;
}

/** Calls one of our API routes with the session's access token. */
export async function apiFetch<T>(
  client: SupabaseClient,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<T> {
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(path, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: init.body ? JSON.stringify(init.body) : undefined,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Algo deu errado. Tente de novo.");
  return json as T;
}
