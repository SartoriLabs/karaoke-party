/**
 * Creates (or resets the password of) an admin user.
 *
 *   NEXT_PUBLIC_SUPABASE_URL=... SUPABASE_SECRET_KEY=... \
 *   ADMIN_USERNAME=admin ADMIN_PASSWORD=... pnpm seed:admin
 *
 * The password only ever comes from the environment: never commit it.
 */
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

function env(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing env var ${name}`);
    process.exit(1);
  }
  return v;
}

async function main() {
  const username = env("ADMIN_USERNAME").trim().toLowerCase();
  const password = env("ADMIN_PASSWORD");
  if (!/^[a-z0-9_.-]{3,32}$/.test(username)) throw new Error("Invalid username");
  if (password.length < 8) throw new Error("Password must have at least 8 characters");

  const db = createClient(env("NEXT_PUBLIC_SUPABASE_URL"), env("SUPABASE_SECRET_KEY"), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: existing, error: selErr } = await db
    .from("admins")
    .select("user_id, email")
    .eq("username", username)
    .maybeSingle();
  if (selErr) throw selErr;

  if (existing) {
    const { error } = await db.auth.admin.updateUserById(existing.user_id, { password });
    if (error) throw error;
    await db.from("admin_login_attempts").delete().eq("username", username);
    console.log(`Admin "${username}" already existed: password updated.`);
    return;
  }

  // Random internal email: the UI logs in by username only.
  const email = `admin-${randomUUID()}@admins.karaoke.invalid`;
  const { data: created, error: createErr } = await db.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: { role: "karaoke_admin" },
  });
  if (createErr || !created.user) throw createErr ?? new Error("createUser failed");

  const { error: insErr } = await db
    .from("admins")
    .insert({ user_id: created.user.id, username, email });
  if (insErr) {
    await db.auth.admin.deleteUser(created.user.id);
    throw insErr;
  }
  console.log(`Admin "${username}" created.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
