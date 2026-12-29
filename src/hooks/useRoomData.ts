"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RealtimePostgresChangesPayload, SupabaseClient } from "@supabase/supabase-js";
import type { Participant, QueueItem, Room } from "@/lib/types";

const ITEM_SELECT =
  "id, room_id, video_id, requested_by, status, position, vote_sum, vote_count, song:songs(video_id, title, thumbnail_url), singers:queue_singers(participant_id, is_requester)";

export type RoomData = {
  room: Room | null;
  participants: Participant[];
  /** Pending songs in the order they were added. */
  queue: QueueItem[];
  /** Song currently on the TV (playing, or just finished while the score shows). */
  current: QueueItem | null;
  loading: boolean;
  refresh: () => Promise<void>;
};

type Options = {
  onReaction?: (row: { id: string; participant_id: string; emoji: string; queue_item_id: string }) => void;
  onItemUpdate?: (row: { id: string; status: string; requested_by: string; video_id: string }) => void;
};

export function useRoomData(
  client: SupabaseClient,
  roomId: string | null,
  options: Options = {},
): RoomData {
  const [room, setRoom] = useState<Room | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [items, setItems] = useState<QueueItem[]>([]);
  const [current, setCurrent] = useState<QueueItem | null>(null);
  const [loading, setLoading] = useState(true);
  const optsRef = useRef(options);
  useEffect(() => {
    optsRef.current = options;
  });

  const refresh = useCallback(async () => {
    if (!roomId) return;
    const [roomRes, partRes, itemsRes] = await Promise.all([
      client.from("rooms").select("id, code, title, status, current_item_id, admin_id").eq("id", roomId).maybeSingle(),
      client.from("participants").select("id, room_id, user_id, name, emoji").eq("room_id", roomId).order("created_at"),
      client
        .from("queue_items")
        .select(ITEM_SELECT)
        .eq("room_id", roomId)
        .in("status", ["pending", "playing"])
        .order("position"),
    ]);
    const r = (roomRes.data as Room | null) ?? null;
    const list = ((itemsRes.data ?? []) as unknown as QueueItem[]);
    let cur: QueueItem | null = null;
    if (r?.current_item_id) {
      cur = list.find((i) => i.id === r.current_item_id) ?? null;
      if (!cur) {
        const { data } = await client.from("queue_items").select(ITEM_SELECT).eq("id", r.current_item_id).maybeSingle();
        cur = (data as unknown as QueueItem | null) ?? null;
      }
    }
    setRoom(r);
    setParticipants((partRes.data ?? []) as Participant[]);
    setItems(list.filter((i) => i.status === "pending"));
    setCurrent(cur);
    setLoading(false);
  }, [client, roomId]);

  useEffect(() => {
    if (!roomId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 120);
    };
    schedule();

    const channel = client
      .channel(`room:${roomId}:${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "rooms", filter: `id=eq.${roomId}` }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "participants", filter: `room_id=eq.${roomId}` }, schedule)
      .on("postgres_changes", { event: "*", schema: "public", table: "queue_singers", filter: `room_id=eq.${roomId}` }, schedule)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "queue_items", filter: `room_id=eq.${roomId}` },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          if (payload.eventType === "UPDATE" && payload.new) {
            optsRef.current.onItemUpdate?.(payload.new as never);
          }
          schedule();
        },
      )
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "reactions", filter: `room_id=eq.${roomId}` },
        (payload: RealtimePostgresChangesPayload<Record<string, unknown>>) => {
          optsRef.current.onReaction?.(payload.new as never);
        },
      )
      .subscribe((status) => {
        // Catch up on anything missed while (re)connecting.
        if (status === "SUBSCRIBED") schedule();
      });

    // Safety net in case a realtime event is dropped (phones sleeping, flaky wifi).
    const poll = setInterval(() => void refresh(), 15000);
    const onVisible = () => document.visibilityState === "visible" && void refresh();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearTimeout(timer);
      clearInterval(poll);
      document.removeEventListener("visibilitychange", onVisible);
      void client.removeChannel(channel);
    };
  }, [client, roomId, refresh]);

  return { room, participants, queue: items, current, loading, refresh };
}
