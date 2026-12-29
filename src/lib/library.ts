import "server-only";
import { serviceClient } from "./supabase/server";
import { getVideos, type VideoInfo } from "./youtube";
import type { Song } from "./types";

/**
 * Returns the library row for a video, fetching it from YouTube (videos.list,
 * 1 unit) and saving it when it isn't in the library yet. Non-embeddable videos
 * are never saved. Returns null when the video doesn't exist.
 */
const RECHECK_MS = 7 * 86400_000;

export async function ensureSong(
  videoId: string,
): Promise<(Song & { embeddable: boolean; reason?: string | null }) | null> {
  const db = serviceClient();
  const { data: existing } = await db
    .from("songs")
    .select("video_id, title, thumbnail_url, channel_title, embeddable, updated_at")
    .eq("video_id", videoId)
    .maybeSingle();
  // Trust a recent library check; re-check older rows (videos can become
  // age-restricted, private or blocked later).
  const fresh = existing && Date.now() - new Date(existing.updated_at).getTime() < RECHECK_MS;
  if (existing?.embeddable && fresh) return existing;

  const [video] = await getVideos([videoId]);
  if (!video) return null;
  if (video.embeddable) await saveSongs([video]);
  else if (existing?.embeddable) await db.from("songs").update({ embeddable: false, updated_at: new Date().toISOString() }).eq("video_id", videoId);
  return video;
}

export async function saveSongs(videos: VideoInfo[]): Promise<number> {
  const rows = videos
    .filter((v) => v.embeddable)
    .map((v) => ({
      video_id: v.video_id,
      title: v.title,
      thumbnail_url: v.thumbnail_url,
      channel_title: v.channel_title,
      embeddable: true,
      updated_at: new Date().toISOString(),
    }));
  if (rows.length === 0) return 0;
  const { error } = await serviceClient().from("songs").upsert(rows, { onConflict: "video_id" });
  if (error) throw error;
  return rows.length;
}
