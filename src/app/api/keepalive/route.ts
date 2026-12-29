import { jsonError, serviceClient } from "@/lib/supabase/server";

// Weekly Vercel cron (see vercel.json) so the free Supabase project never
// pauses for inactivity.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return jsonError("Unauthorized", 401);
  }
  const { data, error } = await serviceClient().rpc("keepalive");
  if (error) return jsonError("Database unreachable", 500);
  return Response.json({ ok: true, open_rooms: data });
}
