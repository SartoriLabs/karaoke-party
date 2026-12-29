import "server-only";
import type { SearchResult } from "./types";
import { unplayableReason, type VideoItem } from "./playability";

// One API key, server-side only. Never rotate across keys (YouTube ToS).
const API = "https://www.googleapis.com/youtube/v3";

function key(): string {
  const k = process.env.YOUTUBE_API_KEY;
  if (!k) throw new Error("Missing env var YOUTUBE_API_KEY");
  return k;
}

export class YouTubeError extends Error {}

const ENTITIES: Record<string, string> = {
  "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'",
};

export function decodeEntities(text: string): string {
  return text
    .replace(/&(amp|lt|gt|quot|apos|#39);/g, (m) => ENTITIES[m] ?? m)
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
}

type Thumbs = Record<string, { url: string } | undefined>;
function thumb(t: Thumbs | undefined): string | null {
  return t?.medium?.url ?? t?.high?.url ?? t?.default?.url ?? null;
}

/** search.list (100 units). Always prefixes "karaoke"; only embeddable videos. */
export async function searchKaraoke(query: string, max = 5): Promise<SearchResult[]> {
  const params = new URLSearchParams({
    part: "snippet",
    type: "video",
    videoEmbeddable: "true",
    maxResults: String(max),
    q: `karaoke ${query}`,
    key: key(),
  });
  const res = await fetch(`${API}/search?${params}`, { cache: "no-store" });
  if (!res.ok) throw new YouTubeError(`search ${res.status}`);
  const json = await res.json();
  type Item = { id?: { videoId?: string }; snippet?: { title?: string; channelTitle?: string; thumbnails?: Thumbs } };
  return ((json.items ?? []) as Item[])
    .filter((i) => i.id?.videoId)
    .map((i) => ({
      video_id: i.id!.videoId!,
      title: decodeEntities(i.snippet?.title ?? ""),
      channel_title: i.snippet?.channelTitle ? decodeEntities(i.snippet.channelTitle) : null,
      thumbnail_url: thumb(i.snippet?.thumbnails),
    }));
}

export type VideoInfo = SearchResult & { embeddable: boolean; reason: string | null };

/**
 * videos.list (1 unit per call, up to 50 ids). Missing ids are not returned.
 * `embeddable` is true only when the video can really play in the TV player
 * (see unplayableReason).
 */
export async function getVideos(ids: string[]): Promise<VideoInfo[]> {
  const region = process.env.YOUTUBE_REGION ?? "BR";
  const out: VideoInfo[] = [];
  for (let i = 0; i < ids.length; i += 50) {
    const params = new URLSearchParams({
      part: "snippet,status,contentDetails",
      id: ids.slice(i, i + 50).join(","),
      maxResults: "50",
      key: key(),
    });
    const res = await fetch(`${API}/videos?${params}`, { cache: "no-store" });
    if (!res.ok) throw new YouTubeError(`videos ${res.status}`);
    const json = await res.json();
    type Item = VideoItem & {
      snippet?: { title?: string; channelTitle?: string; thumbnails?: Thumbs; liveBroadcastContent?: string };
    };
    for (const v of (json.items ?? []) as Item[]) {
      const reason = unplayableReason(v, region);
      out.push({
        video_id: v.id,
        title: v.snippet?.title ?? v.id,
        channel_title: v.snippet?.channelTitle ?? null,
        thumbnail_url: thumb(v.snippet?.thumbnails),
        embeddable: reason === null,
        reason,
      });
    }
  }
  return out;
}

export function normalizeQuery(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, " ").replace(/^karaok[eê]\s+/, "");
}
