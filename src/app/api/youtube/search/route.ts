import { getCaller, jsonError, serviceClient } from "@/lib/supabase/server";
import { getVideos, normalizeQuery, searchKaraoke } from "@/lib/youtube";
import type { SearchResult } from "@/lib/types";

const CACHE_DAYS = 14;
const CACHE_VERSION = "v2:"; // bump when result filtering changes
const SEARCHES_PER_HOUR = 20;

export async function GET(req: Request) {
  const caller = await getCaller(req);
  if (!caller) return jsonError("Sessão inválida. Recarregue a página.", 401);

  const query = normalizeQuery(new URL(req.url).searchParams.get("q") ?? "");
  if (query.length < 2) return jsonError("Digite o nome da música.", 400);
  if (query.length > 100) return jsonError("Busca muito longa.", 400);

  // Only guests inside an open room can spend quota.
  const { data: rooms } = await caller.db.from("rooms").select("id").eq("status", "open").limit(1);
  if (!rooms?.length) return jsonError("Entre em uma sala para buscar.", 403);

  const db = serviceClient();
  const since = new Date(Date.now() - CACHE_DAYS * 86400_000).toISOString();
  const { data: cached } = await db
    .from("youtube_search_cache")
    .select("results")
    .eq("query", CACHE_VERSION + query)
    .gte("created_at", since)
    .maybeSingle();
  if (cached) return Response.json({ results: cached.results as SearchResult[], cached: true });

  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const { count } = await db
    .from("youtube_search_events")
    .select("id", { count: "exact", head: true })
    .eq("user_id", caller.user.id)
    .gte("created_at", hourAgo);
  if ((count ?? 0) >= SEARCHES_PER_HOUR) {
    return jsonError("Muitas buscas seguidas. Espere um pouco ou cole o link do YouTube.", 429);
  }

  let results: SearchResult[];
  try {
    // Ask for a few extra, then drop what can't play on the TV (age-restricted,
    // region-blocked, live...). videos.list costs 1 unit.
    const found = await searchKaraoke(query, 8);
    const ok = new Set(
      (await getVideos(found.map((r) => r.video_id))).filter((v) => v.embeddable).map((v) => v.video_id),
    );
    results = found.filter((r) => ok.has(r.video_id)).slice(0, 5);
  } catch {
    return jsonError("A busca no YouTube não está disponível agora. Tente colar o link do vídeo.", 502);
  }

  await Promise.all([
    db.from("youtube_search_events").insert({ user_id: caller.user.id }),
    db.from("youtube_search_cache").upsert({ query: CACHE_VERSION + query, results, created_at: new Date().toISOString() }),
  ]);
  return Response.json({ results, cached: false });
}
