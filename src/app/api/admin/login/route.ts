import { anonClient, jsonError, serviceClient } from "@/lib/supabase/server";
import { USERNAME_PATTERN } from "@/lib/validation";

const GENERIC = "Usuário ou senha inválidos.";

function lockedMessage(until: string): string {
  const minutes = Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));
  return `Muitas tentativas erradas. Tente de novo em ${minutes} min.`;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const username = String(body?.username ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  if (!username || !password) return jsonError("Preencha usuário e senha.", 400);
  if (!USERNAME_PATTERN.test(username) || password.length > 200) return jsonError(GENERIC, 401);

  const db = serviceClient();
  const { data: lockedUntil } = await db.rpc("admin_login_locked_until", { p_username: username });
  if (lockedUntil) return jsonError(lockedMessage(lockedUntil), 429);

  const { data: admin } = await db
    .from("admins")
    .select("email")
    .eq("username", username)
    .maybeSingle();

  const session = admin
    ? (await anonClient().auth.signInWithPassword({ email: admin.email, password })).data.session
    : null;

  if (!session) {
    const { data: nowLocked } = await db.rpc("admin_login_failed", { p_username: username });
    if (nowLocked) return jsonError(lockedMessage(nowLocked), 429);
    return jsonError(GENERIC, 401);
  }

  await db.rpc("admin_login_succeeded", { p_username: username });
  return Response.json({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
  });
}
