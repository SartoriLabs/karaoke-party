/** Subset of a YouTube videos.list item (parts: snippet, status, contentDetails). */
export type VideoItem = {
  id: string;
  snippet?: { liveBroadcastContent?: string };
  status?: { embeddable?: boolean; privacyStatus?: string; uploadStatus?: string };
  contentDetails?: {
    contentRating?: { ytRating?: string };
    regionRestriction?: { allowed?: string[]; blocked?: string[] };
  };
};

/**
 * Why a video can't play in the TV's embedded player, or null when it can.
 * Age-restricted videos never play embedded (YouTube asks the viewer to sign
 * in), so they're rejected along with non-embeddable, private, live and
 * region-blocked videos.
 */
export function unplayableReason(v: VideoItem, region = "BR"): string | null {
  const s = v.status ?? {};
  if (s.privacyStatus === "private") return "Vídeo privado";
  if ((s.uploadStatus ?? "processed") !== "processed") return "Vídeo indisponível";
  if (s.embeddable !== true) return "Não pode ser incorporado";
  if (v.contentDetails?.contentRating?.ytRating === "ytAgeRestricted") return "Vídeo com restrição de idade";
  const live = v.snippet?.liveBroadcastContent;
  if (live === "live" || live === "upcoming") return "Transmissão ao vivo";
  const rr = v.contentDetails?.regionRestriction;
  if (rr?.blocked?.includes(region)) return "Bloqueado no Brasil";
  if (rr?.allowed && !rr.allowed.includes(region)) return "Bloqueado no Brasil";
  return null;
}

/** Short Portuguese explanation for a YouTube IFrame Player error code. */
export function playerErrorMessage(code: number): string {
  switch (code) {
    case 100:
      return "o vídeo foi removido ou é privado";
    case 101:
    case 150:
      return "o YouTube não deixou tocar aqui (pediu login ou o dono bloqueou)";
    case 152:
    case 153:
      return "o YouTube recusou o player";
    case 2:
      return "o link do vídeo é inválido";
    default:
      return "o YouTube não conseguiu tocar o vídeo";
  }
}

/**
 * Tip shown on the TV failure card for errors 101/150. The video passed the
 * embeddable check, so this usually means YouTube asked the browser to sign
 * in / prove it's not a bot, which happens when the browser blocks
 * youtube.com's third-party cookies (Brave Shields, strict tracking modes).
 */
export function playerErrorTip(code: number): string | null {
  if (code !== 101 && code !== 150) return null;
  return "Dica: no Brave, desligue o Shields (ícone do leão) para este site. Em outros navegadores, libere cookies de terceiros para youtube.com.";
}
