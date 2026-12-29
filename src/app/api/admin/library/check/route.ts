import { getCaller, isAdmin, jsonError } from "@/lib/supabase/server";
import { parseYouTubeId } from "@/lib/youtube-url";
import { getVideos } from "@/lib/youtube";

export type CheckRow = {
  line: string;
  video_id: string | null;
  title: string | null;
  thumbnail_url: string | null;
  embeddable: boolean;
  reason: string | null;
};

const MAX_LINES = 100;

export async function POST(req: Request) {
  const caller = await getCaller(req);
  if (!caller || !(await isAdmin(caller))) return jsonError("Acesso restrito.", 403);

  const body = await req.json().catch(() => null);
  const lines = String(body?.text ?? "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return jsonError("Cole pelo menos um link do YouTube.", 400);
  if (lines.length > MAX_LINES) return jsonError(`Máximo de ${MAX_LINES} links por vez.`, 400);

  const ids = [...new Set(lines.map(parseYouTubeId).filter((id): id is string => Boolean(id)))];
  let videos;
  try {
    videos = ids.length ? await getVideos(ids) : [];
  } catch {
    return jsonError("Não foi possível consultar o YouTube agora.", 502);
  }
  const byId = new Map(videos.map((v) => [v.video_id, v]));

  const rows: CheckRow[] = lines.map((line) => {
    const id = parseYouTubeId(line);
    if (!id) return { line, video_id: null, title: null, thumbnail_url: null, embeddable: false, reason: "Link inválido" };
    const v = byId.get(id);
    if (!v) return { line, video_id: id, title: null, thumbnail_url: null, embeddable: false, reason: "Vídeo não encontrado" };
    return {
      line,
      video_id: id,
      title: v.title,
      thumbnail_url: v.thumbnail_url,
      embeddable: v.embeddable,
      reason: v.embeddable ? null : "Não pode ser incorporado",
    };
  });
  return Response.json({ rows });
}
