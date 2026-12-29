import { getCaller, jsonError } from "@/lib/supabase/server";
import { ensureSong } from "@/lib/library";
import { parseYouTubeId } from "@/lib/youtube-url";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const caller = await getCaller(req);
  if (!caller) return jsonError("Sessão inválida. Recarregue a página.", 401);

  const body = await req.json().catch(() => null);
  const roomId = String(body?.room_id ?? "");
  const raw = String(body?.video ?? "");
  const videoId = /^[A-Za-z0-9_-]{11}$/.test(raw) ? raw : parseYouTubeId(raw);
  const coSingers: string[] = Array.isArray(body?.co_singer_ids) ? body.co_singer_ids.map(String) : [];
  if (!UUID.test(roomId)) return jsonError("Sala inválida.", 400);
  if (coSingers.length > 3 || !coSingers.every((id) => UUID.test(id))) {
    return jsonError("Convide no máximo 3 pessoas da sala.", 400);
  }
  if (!videoId) return jsonError("Link do YouTube inválido.", 400);

  // Must be a guest of this room before we spend YouTube quota.
  const { data: me } = await caller.db
    .from("participants")
    .select("id")
    .eq("room_id", roomId)
    .eq("user_id", caller.user.id)
    .maybeSingle();
  if (!me) return jsonError("Entre na festa antes de pedir músicas.", 403);

  let song;
  try {
    song = await ensureSong(videoId);
  } catch {
    return jsonError("Não foi possível consultar o YouTube agora. Tente de novo.", 502);
  }
  if (!song) return jsonError("Vídeo não encontrado no YouTube.", 404);
  if (!song.embeddable) {
    const why = "reason" in song && song.reason ? ` (${song.reason.toLowerCase()})` : "";
    return jsonError(`Esse vídeo não pode tocar na TV${why}. Escolha outro.`, 422);
  }

  const { data, error } = await caller.db.rpc("request_song", {
    p_room_id: roomId,
    p_video_id: videoId,
    p_co_singer_ids: coSingers,
  });
  if (error) return jsonError(error.message, 400);
  return Response.json({ queue_item_id: data, song });
}
