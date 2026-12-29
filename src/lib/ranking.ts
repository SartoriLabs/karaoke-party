export type RankingRow = {
  participant_id: string;
  name: string;
  emoji: string;
  average: number;
  songs_sung: number;
  ratings_received: number;
};

export const MEDALS = ["🥇", "🥈", "🥉"] as const;

/** Medal for the top 3, otherwise the position number. */
export function rankLabel(index: number): string {
  return index < 3 ? MEDALS[index] : `${index + 1}º`;
}

export function normalizeRanking(rows: unknown): RankingRow[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r) => ({
    participant_id: String(r.participant_id),
    name: String(r.name),
    emoji: String(r.emoji),
    average: Number(r.average),
    songs_sung: Number(r.songs_sung),
    ratings_received: Number(r.ratings_received),
  }));
}
