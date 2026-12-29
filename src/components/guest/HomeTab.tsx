"use client";

import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_REACTIONS_PER_SONG, REACTION_EMOJIS } from "@/lib/constants";
import { errorMessage } from "@/lib/supabase/browser";
import { joinNames, singersOf } from "@/lib/names";
import { displayName, type Participant, type QueueItem } from "@/lib/types";

type Props = {
  client: SupabaseClient;
  roomId: string;
  me: Participant;
  current: QueueItem | null;
  participants: Participant[];
  notify: (msg: string, tone?: "info" | "error") => void;
};

export function HomeTab({ client, roomId, me, current, participants, notify }: Props) {
  const itemId = current?.id ?? null;
  const playing = current?.status === "playing";
  const votingOpen = current?.status === "playing" || current?.status === "done";
  const singers = current ? singersOf(current, participants) : [];
  const amSinger = singers.some((s) => s.id === me.id);

  const [used, setUsed] = useState(0);
  const [myVote, setMyVote] = useState<number | null>(null);
  const [loadedFor, setLoadedFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const usedRef = useRef(0);
  const [flash, setFlash] = useState<string | null>(null);

  useEffect(() => {
    if (!itemId) return;
    let cancelled = false;
    (async () => {
      const [r, v] = await Promise.all([
        client.from("reactions").select("id", { count: "exact", head: true }).eq("queue_item_id", itemId).eq("participant_id", me.id),
        client.from("votes").select("score").eq("queue_item_id", itemId).eq("participant_id", me.id).maybeSingle(),
      ]);
      if (cancelled) return;
      usedRef.current = r.count ?? 0;
      setUsed(usedRef.current);
      setMyVote((v.data?.score as number | undefined) ?? null);
      setLoadedFor(itemId);
    })();
    return () => {
      cancelled = true;
    };
  }, [client, itemId, me.id]);

  const ready = loadedFor === itemId;
  const remaining = ready ? Math.max(0, MAX_REACTIONS_PER_SONG - used) : 0;

  // Taps can be fast: count optimistically in a ref so the 6th tap is blocked
  // right away, and roll back if the server refuses.
  async function react(emoji: string) {
    if (!playing || !ready || usedRef.current >= MAX_REACTIONS_PER_SONG) return;
    usedRef.current += 1;
    setUsed(usedRef.current);
    setFlash(emoji);
    setTimeout(() => setFlash(null), 600);
    const { error } = await client.rpc("send_reaction", { p_room_id: roomId, p_emoji: emoji });
    if (error) {
      usedRef.current = Math.max(0, usedRef.current - 1);
      setUsed(usedRef.current);
      notify(errorMessage(error), "error");
    }
  }

  async function vote(score: number) {
    if (!itemId || myVote !== null || busy) return;
    setBusy(true);
    setMyVote(score);
    const { error } = await client.rpc("cast_vote", { p_room_id: roomId, p_queue_item_id: itemId, p_score: score });
    if (error) {
      setMyVote(null);
      notify(errorMessage(error), "error");
    } else {
      notify(`Nota ${score} enviada!`);
    }
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-6">
      <section className="rounded-2xl bg-gradient-to-br from-primary to-primary-dark p-5 text-snow shadow-lg">
        <div className="text-xs font-semibold uppercase tracking-widest text-snow/70">
          {current ? (playing ? "Tocando agora" : "Acabou de tocar") : "Nada tocando"}
        </div>
        <h2 className="mt-1 line-clamp-2 text-xl font-bold leading-tight">
          {current?.song?.title ?? "Peça uma música na aba Pedir 🎵"}
        </h2>
        {current && (
          <div className="mt-3 text-sm">
            <span className="text-snow/70">Intérpretes: </span>
            <span className="font-semibold">{joinNames(singers.map(displayName))}</span>
          </div>
        )}
      </section>

      <section>
        <div className="mb-2 flex items-baseline justify-between">
          <h3 className="font-bold">Mande uma reação para a TV</h3>
          <span className="text-sm text-muted">{playing ? `${remaining}/${MAX_REACTIONS_PER_SONG}` : ""}</span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {REACTION_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => react(e)}
              disabled={!playing || !ready || remaining <= 0}
              aria-label={`Reagir com ${e}`}
              className={`aspect-square rounded-2xl border border-line bg-surface text-3xl transition active:scale-90 disabled:opacity-30 ${
                flash === e ? "animate-pop bg-gold/30" : ""
              }`}
            >
              {e}
            </button>
          ))}
        </div>
        {playing && ready && remaining <= 0 && (
          <p className="mt-2 text-center text-sm text-muted">Você usou suas 5 reações nessa música.</p>
        )}
      </section>

      <section>
        <h3 className="mb-2 font-bold">Sua nota</h3>
        {!current || !votingOpen ? (
          <p className="text-sm text-muted">A votação abre quando uma música começar.</p>
        ) : amSinger ? (
          <p className="rounded-xl bg-surface-2 px-4 py-3 text-center">🎤 É a sua vez! Você não vota na sua própria música.</p>
        ) : (
          <>
            <div className="grid grid-cols-5 gap-2">
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => vote(n)}
                  disabled={!ready || myVote !== null}
                  className={`rounded-xl border py-3 text-xl font-black tabular-nums transition active:scale-95 ${
                    myVote === n
                      ? "border-gold bg-gold text-night"
                      : "border-line bg-surface disabled:opacity-40"
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
            <p className="mt-2 text-center text-sm text-muted">
              {myVote !== null ? `Você deu nota ${myVote}. Seu voto é secreto 🤫` : "Um voto por música. É secreto!"}
            </p>
          </>
        )}
      </section>
    </div>
  );
}
