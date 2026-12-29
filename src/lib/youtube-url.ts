const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * Extracts a YouTube video id from a URL (watch, youtu.be, shorts, embed, live,
 * music.youtube.com). Returns null when the text isn't a YouTube video URL.
 */
export function parseYouTubeId(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "").toLowerCase();
  let id: string | null = null;
  if (host === "youtu.be") {
    id = url.pathname.split("/")[1] ?? null;
  } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (url.pathname === "/watch") {
      id = url.searchParams.get("v");
    } else {
      const match = url.pathname.match(/^\/(shorts|embed|live|v)\/([^/?#]+)/);
      id = match ? match[2] : null;
    }
  }
  return id && ID.test(id) ? id : null;
}

/** True when the text looks like a URL the user pasted (even if not a valid video). */
export function looksLikeUrl(input: string): boolean {
  const t = input.trim();
  return /^https?:\/\//i.test(t) || /^(www\.|m\.)?(youtube\.com|youtu\.be)\//i.test(t);
}
