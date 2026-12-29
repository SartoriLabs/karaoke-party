"use client";

import { formatScore } from "@/lib/score";
import { rankLabel, type RankingRow } from "@/lib/ranking";

export function RankingTable({ rows, size = "md" }: { rows: RankingRow[]; size?: "md" | "lg" }) {
  if (rows.length === 0) {
    return (
      <p className="p-6 text-center text-muted">
        Ninguém foi avaliado ainda. Cante e peça para a galera votar!
      </p>
    );
  }
  const big = size === "lg";
  return (
    <ol className={`flex flex-col ${big ? "gap-3" : "gap-2"}`}>
      {rows.map((r, i) => {
        const top = i < 3;
        return (
          <li
            key={r.participant_id}
            className={`flex items-center gap-3 rounded-xl border px-4 ${big ? "py-4 text-2xl" : "py-3"} ${
              top
                ? "border-gold/60 bg-gold/15 font-semibold"
                : "border-line bg-surface"
            }`}
          >
            <span className={`w-10 shrink-0 text-center ${top ? (big ? "text-4xl" : "text-2xl") : "text-muted"}`}>
              {rankLabel(i)}
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate">
                {r.emoji} {r.name}
              </div>
              <div className={`text-muted ${big ? "text-base" : "text-xs"}`}>
                {r.songs_sung} {r.songs_sung === 1 ? "música" : "músicas"} · {r.ratings_received}{" "}
                {r.ratings_received === 1 ? "avaliação" : "avaliações"}
              </div>
            </div>
            <span className={`shrink-0 font-black tabular-nums ${top ? "text-gold" : ""} ${big ? "text-4xl" : "text-xl"}`}>
              {formatScore(r.average)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
