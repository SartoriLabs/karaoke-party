import "server-only";
import { createClient, type SupabaseClient, type User } from "@supabase/supabase-js";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing env var ${name}`);
  return value;
}

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

/** Service-role client. Bypasses RLS: only use after checking permissions. */
export function serviceClient(): SupabaseClient {
  return createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), noSession);
}

/** Client with no session, used for password sign-in. */
export function anonClient(): SupabaseClient {
  return createClient(
    env("NEXT_PUBLIC_SUPABASE_URL"),
    env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"),
    noSession,
  );
}

/** Client acting as the caller, so RLS and auth.uid() apply. */
export function userClient(token: string): SupabaseClient {
  return createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), {
    ...noSession,
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
}

export type Caller = { user: User; token: string; db: SupabaseClient };

/** Validates the bearer token of a request. Returns null when missing or invalid. */
export async function getCaller(req: Request): Promise<Caller | null> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token) return null;
  const { data, error } = await anonClient().auth.getUser(token);
  if (error || !data.user) return null;
  return { user: data.user, token, db: userClient(token) };
}

export async function isAdmin(caller: Caller): Promise<boolean> {
  const { data } = await serviceClient()
    .from("admins")
    .select("user_id")
    .eq("user_id", caller.user.id)
    .maybeSingle();
  return Boolean(data);
}

export function jsonError(message: string, status: number): Response {
  return Response.json({ error: message }, { status });
}
