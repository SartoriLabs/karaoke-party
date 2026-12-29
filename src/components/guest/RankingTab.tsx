"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeRanking, type RankingRow } from "@/lib/ranking";
import { RankingTable } from "@/components/RankingTable";
import { Spinner } from "@/components/ui";

export function RankingTab({ client, roomId, version }: { client: SupabaseClient; roomId: string; version: string }) {
  const [rows, setRows] = useState<RankingRow[] | null>(null);
  useEffect(() => {
    let cancelled = false;
    client.rpc("room_ranking", { p_room_id: roomId }).then(({ data }) => {
      if (!cancelled) setRows(normalizeRanking(data));
    });
    return () => {
      cancelled = true;
    };
  }, [client, roomId, version]);

  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Ranking da festa</h2>
      {rows === null ? <Spinner /> : <RankingTable rows={rows} />}
    </div>
  );
}
