export type Room = {
  id: string;
  code: string;
  title: string;
  status: "open" | "closed";
  current_item_id: string | null;
  admin_id?: string;
};

export type Participant = {
  id: string;
  room_id: string;
  user_id: string;
  name: string;
  emoji: string;
};

export type Song = {
  video_id: string;
  title: string;
  thumbnail_url: string | null;
  channel_title?: string | null;
  embeddable?: boolean;
};

export type QueueStatus = "pending" | "playing" | "done" | "skipped" | "failed" | "removed";

export type QueueItem = {
  id: string;
  room_id: string;
  video_id: string;
  requested_by: string;
  status: QueueStatus;
  position: number;
  vote_sum: number;
  vote_count: number;
  song: Song | null;
  singers: { participant_id: string; is_requester: boolean }[];
};

export type SearchResult = {
  video_id: string;
  title: string;
  thumbnail_url: string | null;
  channel_title: string | null;
};

export function displayName(p: Pick<Participant, "name" | "emoji">): string {
  return `${p.emoji} ${p.name}`;
}
