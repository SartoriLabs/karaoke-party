import { getCaller, isAdmin, jsonError } from "@/lib/supabase/server";
import { getVideos } from "@/lib/youtube";
import { saveSongs } from "@/lib/library";

export async function POST(req: Request) {
  const caller = await getCaller(req);
  if (!caller || !(await isAdmin(caller))) return jsonError("Acesso restrito.", 403);

  const body = await req.json().catch(() => null);
  const ids: string[] = Array.isArray(body?.video_ids)
    ? [...new Set<string>(body.video_ids.map(String))].filter((id) => /^[A-Za-z0-9_-]{11}$/.test(id))
    : [];
  if (ids.length === 0) return jsonError("Nenhum vídeo válido para salvar.", 400);
  if (ids.length > 100) return jsonError("Máximo de 100 vídeos por vez.", 400);

  try {
    // Re-check on the server: only embeddable videos ever enter the library.
    const videos = await getVideos(ids);
    const saved = await saveSongs(videos);
    return Response.json({ saved });
  } catch {
    return jsonError("Não foi possível salvar agora. Tente de novo.", 502);
  }
}
