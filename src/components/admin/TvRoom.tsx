"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { INTRO_MS, SCORE_SCREEN_MS } from "@/lib/constants";
import { joinNames, singersOf } from "@/lib/names";
import { normalizeRanking, type RankingRow } from "@/lib/ranking";
import { formatScore, pickPhrase, scoreOf } from "@/lib/score";
import { playerErrorMessage } from "@/lib/playability";
import { errorMessage } from "@/lib/supabase/browser";
import { displayName, type Room } from "@/lib/types";
import { useRoomData } from "@/hooks/useRoomData";
import { RankingTable } from "@/components/RankingTable";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button, ConfirmModal } from "@/components/ui";
import { QrCode } from "./QrCode";
import { YouTubePlayer, type PlayerHandle } from "./YouTubePlayer";

const FAILED_CARD_MS = 5000;

type Phase = "live" | "score" | "ranking" | "trophy" | "final";
type Confirm = "reset" | "skip" | "end" | null;
type ScoreCard = { itemId: string; title: string; singers: string; seed: number; voteSum: number; voteCount: number };
type FailedCard = { title: string; requester: string; reason: string; signIn: boolean };
type FloatingReaction = { id: string; emoji: string; label: string; x: number };

type Props = {
  client: SupabaseClient;
  room: Room;
  onNewRoom: () => void;
  onExit: () => void;
};

export function TvRoom({ client, room, onNewRoom, onExit }: Props) {
  const [started, setStarted] = useState(false);
  const [phase, setPhase] = useState<Phase>("live");
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [scoreCard, setScoreCard] = useState<ScoreCard | null>(null);
  const [ranking, setRanking] = useState<RankingRow[]>([]);
  const [introFor, setIntroFor] = useState<string | null>(null);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [banner, setBanner] = useState<string | null>(null);
  const [failed, setFailed] = useState<FailedCard | null>(null);

  const player = useRef<PlayerHandle>(null);
  const busy = useRef(false);
  const loadedItem = useRef<string | null>(null);
  const participantsRef = useRef<Map<string, string>>(new Map());
  const phaseRef = useRef<Phase>("live");
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const data = useRoomData(client, room.id, {
    onReaction: (r) => {
      const label = participantsRef.current.get(r.participant_id) ?? "";
      setReactions((list) => [...list.slice(-30), { id: r.id, emoji: r.emoji, label, x: 5 + Math.random() * 55 }]);
      setTimeout(() => setReactions((list) => list.filter((x) => x.id !== r.id)), 4600);
    },
  });

  useEffect(() => {
    participantsRef.current = new Map(data.participants.map((p) => [p.id, displayName(p)]));
  }, [data.participants]);

  // TvRoom only renders on the client (AdminApp shows a spinner on the server).
  const joinUrl = useMemo(() => `${window.location.origin}/r/${room.code}`, [room.code]);

  const playing = data.current?.status === "playing" ? data.current : null;
  const { current, participants } = data;
  const singers = useMemo(
    () => (current ? singersOf(current, participants) : []),
    [current, participants],
  );

  const showBanner = useCallback((msg: string) => {
    setBanner(msg);
    setTimeout(() => setBanner((b) => (b === msg ? null : b)), 5000);
  }, []);

  const rpc = useCallback(
    async (fn: string, args: Record<string, unknown>) => {
      const { data: out, error } = await client.rpc(fn, args);
      if (error) {
        showBanner(errorMessage(error));
        throw error;
      }
      return out;
    },
    [client, showBanner],
  );

  const startNext = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      await rpc("start_next", { p_room_id: room.id });
      await data.refresh();
    } catch {
      /* banner already shown */
    } finally {
      busy.current = false;
    }
  }, [rpc, room.id, data]);

  // Start the next song whenever the TV is idle and something is queued.
  useEffect(() => {
    if (started && phase === "live" && !data.loading && !playing && data.queue.length > 0) {
      const t = setTimeout(() => void startNext(), 0);
      return () => clearTimeout(t);
    }
  }, [started, phase, data.loading, playing, data.queue.length, startNext]);

  // New song: cue it, show the intro card, then play.
  const playingId = playing?.id ?? null;
  const playingVideo = playing?.video_id ?? null;
  useEffect(() => {
    if (!started) return;
    if (!playingId || !playingVideo) {
      if (loadedItem.current) player.current?.stop();
      loadedItem.current = null;
      return;
    }
    if (loadedItem.current === playingId) return;
    loadedItem.current = playingId;
    player.current?.cue(playingVideo);
    setIntroFor(playingId);
    const t = setTimeout(() => {
      setIntroFor((cur) => (cur === playingId ? null : cur));
      if (loadedItem.current === playingId && phaseRef.current === "live") player.current?.play();
    }, INTRO_MS);
    return () => clearTimeout(t);
  }, [started, playingId, playingVideo]);

  // Don't resume the video while an overlay is open.
  useEffect(() => {
    if (phase !== "live") player.current?.pause();
  }, [phase]);

  const loadRanking = useCallback(async () => {
    const { data: rows } = await client.rpc("room_ranking", { p_room_id: room.id });
    const list = normalizeRanking(rows);
    setRanking(list);
    return list;
  }, [client, room.id]);

  async function handleEnded() {
    const item = playing;
    if (!item || loadedItem.current !== item.id || busy.current) return;
    busy.current = true;
    try {
      const ended = (await rpc("end_item", { p_queue_item_id: item.id, p_outcome: "done" })) as {
        vote_sum: number;
        vote_count: number;
      };
      setScoreCard({
        itemId: item.id,
        title: item.song?.title ?? "",
        singers: joinNames(singers.map(displayName)),
        seed: Math.random(),
        voteSum: ended.vote_sum,
        voteCount: ended.vote_count,
      });
      setPhase("score");
      await data.refresh();
    } catch {
      /* banner shown */
    } finally {
      busy.current = false;
    }
    setTimeout(() => {
      setScoreCard(null);
      setPhase((p) => (p === "score" ? "live" : p));
      void startNext();
    }, SCORE_SCREEN_MS);
  }

  // A video that won't play is never dropped silently: the TV shows why for a
  // few seconds, the requester's phone gets a notice (realtime), then the
  // next song starts.
  async function handleError(code: number) {
    const item = playing;
    if (!item || busy.current) return;
    busy.current = true;
    player.current?.stop();
    loadedItem.current = null;
    const requester = data.participants.find((p) => p.id === item.requested_by);
    setFailed({
      title: item.song?.title ?? "Vídeo",
      requester: requester ? displayName(requester) : "",
      reason: playerErrorMessage(code),
      signIn: code === 150 || code === 101,
    });
    try {
      await rpc("end_item", { p_queue_item_id: item.id, p_outcome: "failed" });
    } catch {
      /* banner shown */
    }
    await new Promise((r) => setTimeout(r, FAILED_CARD_MS));
    setFailed(null);
    busy.current = false;
    await startNext();
  }

  async function skip() {
    setConfirm(null);
    const item = playing;
    if (!item) return;
    player.current?.stop();
    try {
      await rpc("end_item", { p_queue_item_id: item.id, p_outcome: "skipped" });
    } catch {
      return;
    }
    await startNext();
  }

  async function resetQueue() {
    setConfirm(null);
    try {
      const n = (await rpc("reset_queue", { p_room_id: room.id })) as number;
      showBanner(n ? `Fila limpa (${n} ${n === 1 ? "música removida" : "músicas removidas"}).` : "A fila já estava vazia.");
      await data.refresh();
    } catch {
      /* banner shown */
    }
  }

  async function showRanking() {
    player.current?.pause();
    await loadRanking();
    setPhase("ranking");
  }

  function backFromRanking() {
    setPhase("live");
    if (playing && introFor !== playing.id) player.current?.play();
  }

  async function endParty() {
    setConfirm(null);
    player.current?.pause();
    if (playing) {
      try {
        await rpc("end_item", { p_queue_item_id: playing.id, p_outcome: "done" });
        player.current?.stop();
        loadedItem.current = null;
      } catch {
        /* banner shown */
      }
    }
    await loadRanking();
    setPhase("trophy");
    setTimeout(() => setPhase((p) => (p === "trophy" ? "final" : p)), 4500);
  }

  async function continueParty() {
    setPhase("live");
    await startNext();
  }

  async function closeRoom(then: () => void) {
    try {
      await rpc("close_room", { p_room_id: room.id });
    } catch {
      return;
    }
    then();
  }

  const liveScore = playing ? `${formatScore(scoreOf(playing.vote_sum, playing.vote_count))}/10` : null;
  const winner = ranking[0];

  // Score card follows late votes while it's on screen.
  const card = scoreCard
    ? data.current?.id === scoreCard.itemId
      ? { ...scoreCard, voteSum: data.current.vote_sum, voteCount: data.current.vote_count }
      : scoreCard
    : null;
  const cardScore = card ? scoreOf(card.voteSum, card.voteCount) : 10;

  return (
    <div className="grid h-dvh grid-cols-[1fr_clamp(240px,22vw,340px)] gap-4 overflow-hidden p-4">
      {/* Left: header, video, controls */}
      <div className="relative flex min-w-0 flex-col gap-3">
        <header className="flex items-start gap-4">
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[clamp(1.25rem,2.6vw,2.5rem)] font-black leading-tight" title={data.current?.song?.title}>
              {playing?.song?.title ?? room.title}
            </h1>
            <p className="truncate text-[clamp(0.9rem,1.5vw,1.4rem)] text-muted">
              {playing ? (
                <>
                  <span>Intérpretes: </span>
                  <span className="font-semibold text-fg">{joinNames(singers.map((s) => s.name))}</span>
                </>
              ) : (
                "Escaneie o QR code e peça sua música 🎤"
              )}
            </p>
          </div>
          {liveScore && (
            <div className="shrink-0 rounded-2xl bg-gold px-5 py-2 text-right text-night shadow-lg">
              <div className="text-[10px] font-bold uppercase tracking-widest">Nota</div>
              <div className="text-[clamp(1.5rem,3vw,2.75rem)] font-black tabular-nums leading-none">{liveScore}</div>
            </div>
          )}
        </header>

        <div className="relative min-h-0 flex-1 overflow-hidden rounded-3xl bg-black">
          <YouTubePlayer ref={player} onEnded={handleEnded} onError={handleError} />

          {!playing && started && phase === "live" && (
            <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-primary-dark to-night text-center text-snow">
              <div>
                <div className="text-7xl">🎤</div>
                <p className="mt-4 text-3xl font-bold">A fila está vazia</p>
                <p className="mt-2 text-xl text-snow/70">Escaneie o QR code ao lado e peça uma música!</p>
              </div>
            </div>
          )}

          {playing && introFor === playing.id && phase === "live" && (
            <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-primary to-primary-dark p-10 text-center text-snow animate-fade-in">
              <div className="max-w-full">
                <p className="text-xl font-semibold uppercase tracking-[0.3em] text-gold">Agora no palco</p>
                <p className="mt-6 text-[clamp(2rem,4.5vw,4.5rem)] font-black leading-tight animate-pop">
                  {joinNames(singers.map(displayName))}
                </p>
                <p className="mx-auto mt-6 line-clamp-2 max-w-4xl text-2xl text-snow/80">{playing.song?.title}</p>
              </div>
            </div>
          )}
        </div>

        {failed && (
          <div className="absolute inset-x-0 top-[20%] z-10 mx-auto w-[min(90%,48rem)] rounded-3xl border-2 border-pink bg-night/95 p-8 text-center text-snow shadow-2xl animate-pop" role="alert">
            <div className="text-5xl">⚠️</div>
            <p className="mt-3 text-3xl font-black">Não deu para tocar essa</p>
            <p className="mx-auto mt-2 line-clamp-2 text-xl text-snow/80">{failed.title}</p>
            <p className="mt-3 text-lg text-gold">Motivo: {failed.reason}.</p>
            <p className="mt-1 text-lg text-snow/70">
              {failed.requester ? `Avisamos ${failed.requester} no celular. ` : ""}Indo para a próxima…
            </p>
            {failed.signIn && (
              <p className="mt-4 text-sm text-snow/60">
                Dica: deixe este navegador logado no YouTube e permita cookies de youtube.com (cookies de terceiros).
              </p>
            )}
          </div>
        )}

        <footer className="flex flex-wrap items-center gap-3">
          <Button variant="ghost" onClick={() => setConfirm("reset")}>🗑️ Resetar fila</Button>
          <Button variant="ghost" onClick={() => setConfirm("skip")} disabled={!playing}>⏭️ Pular música</Button>
          <Button variant="ghost" onClick={showRanking}>🏆 Exibir ranking</Button>
          <Button variant="pink" onClick={() => setConfirm("end")}>🏁 Encerrar</Button>
          <div className="ml-auto flex items-center gap-3 text-sm text-muted">
            <span>{data.participants.length} na festa · {data.queue.length} na fila</span>
            <ThemeToggle />
          </div>
        </footer>

        {/* Overlays (cover the left column; the QR code stays visible) */}
        {!started && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-bg/95 text-center">
            <div className="flex flex-col items-center gap-6">
              <h1 className="text-5xl font-black">{room.title}</h1>
              <p className="max-w-xl text-xl text-muted">
                Os navegadores só liberam o som depois de um clique. Toque em Começar para abrir a festa.
              </p>
              <Button variant="gold" className="px-12 py-5 text-3xl" onClick={() => setStarted(true)} autoFocus>
                ▶ Começar
              </Button>
            </div>
          </div>
        )}

        {phase === "score" && card && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-gradient-to-br from-primary-dark to-night p-10 text-center text-snow animate-fade-in">
            <div className="flex max-w-full flex-col items-center">
              <p className="line-clamp-2 max-w-4xl text-2xl text-snow/80">{card.title}</p>
              <p className="mt-2 text-3xl font-bold">{card.singers}</p>
              <p className="mt-8 text-[clamp(5rem,14vw,12rem)] font-black leading-none text-gold tabular-nums animate-pop">
                {formatScore(cardScore)}/10
              </p>
              <p className="mt-8 max-w-4xl text-[clamp(1.5rem,3vw,2.75rem)] font-bold text-pink">
                {pickPhrase(cardScore, () => card.seed)}
              </p>
              {card.voteCount === 0 && (
                <p className="mt-4 text-lg text-snow/60">Ninguém votou: essa não entra no ranking.</p>
              )}
            </div>
          </div>
        )}

        {phase === "ranking" && (
          <div className="absolute inset-0 z-20 flex flex-col gap-4 overflow-hidden bg-bg p-8 animate-fade-in">
            <div className="flex items-center justify-between">
              <h2 className="text-4xl font-black">🏆 Ranking</h2>
              <Button onClick={backFromRanking} className="px-8 text-xl">Voltar</Button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pr-2">
              <RankingTable rows={ranking} size="lg" />
            </div>
          </div>
        )}

        {phase === "trophy" && (
          <div className="absolute inset-0 z-20 grid place-items-center bg-gradient-to-b from-primary-dark to-night text-center text-snow">
            <div className="flex flex-col items-center">
              <div className="text-[clamp(6rem,16vw,14rem)] leading-none animate-trophy">🏆</div>
              {winner ? (
                <>
                  <p className="mt-6 text-2xl font-semibold uppercase tracking-[0.3em] text-gold animate-fade-in">Campeão da noite</p>
                  <p className="mt-3 text-[clamp(2.5rem,6vw,5rem)] font-black animate-pop">{winner.emoji} {winner.name}</p>
                  <p className="mt-2 text-5xl font-black text-gold tabular-nums">{formatScore(winner.average)}/10</p>
                </>
              ) : (
                <p className="mt-6 text-3xl font-bold">Ninguém foi avaliado ainda!</p>
              )}
            </div>
          </div>
        )}

        {phase === "final" && (
          <div className="absolute inset-0 z-20 flex flex-col gap-4 overflow-hidden bg-bg p-8 animate-fade-in">
            <h2 className="text-4xl font-black">🏆 Ranking final</h2>
            <div className="min-h-0 flex-1 overflow-y-auto pr-2">
              <RankingTable rows={ranking} size="lg" />
            </div>
            <div className="flex flex-wrap gap-3">
              <Button variant="gold" className="px-8 text-xl" onClick={continueParty}>Continuar</Button>
              <Button className="px-8 text-xl" onClick={() => closeRoom(onNewRoom)}>Nova sala</Button>
              <Button variant="ghost" className="px-8 text-xl" onClick={() => closeRoom(onExit)}>Sair</Button>
            </div>
          </div>
        )}

        {banner && (
          <div className="absolute left-1/2 top-24 z-30 -translate-x-1/2 rounded-xl bg-pink px-5 py-3 font-semibold text-snow shadow-lg animate-fade-in" role="status">
            {banner}
          </div>
        )}
      </div>

      {/* Right: QR code (always visible), reactions, up next */}
      <aside className="flex min-h-0 flex-col gap-4">
        <div className="flex flex-col items-center gap-2 rounded-3xl border border-line bg-surface p-4 text-center">
          <p className="text-sm font-bold uppercase tracking-widest text-pink">Entre na festa</p>
          {joinUrl && <QrCode value={joinUrl} size={220} />}
          <p className="text-3xl font-black tracking-[0.2em]">{room.code}</p>
          <p className="break-all text-xs text-muted">{joinUrl.replace(/^https?:\/\//, "")}</p>
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden rounded-3xl border border-line bg-surface/50" aria-label="Reações">
          {reactions.length === 0 && (
            <p className="absolute inset-x-0 top-4 px-4 text-center text-sm text-muted">As reações da galera aparecem aqui</p>
          )}
          {reactions.map((r) => (
            <div
              key={r.id}
              className="absolute bottom-2 flex flex-col items-center animate-float-up"
              style={{ left: `${r.x}%` }}
            >
              <span className="text-6xl drop-shadow-lg">{r.emoji}</span>
              <span className="mt-1 max-w-[10rem] truncate rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-snow">
                {r.label}
              </span>
            </div>
          ))}
        </div>

        {data.queue.length > 0 && (
          <div className="rounded-3xl border border-line bg-surface p-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-widest text-muted">Próximas</p>
            <ol className="flex flex-col gap-1.5 text-sm">
              {data.queue.slice(0, 3).map((q, i) => (
                <li key={q.id} className="flex gap-2">
                  <span className="font-black text-gold">{i + 1}</span>
                  <span className="min-w-0 flex-1 truncate">{q.song?.title}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </aside>

      <ConfirmModal
        open={confirm === "reset"}
        title="Resetar fila?"
        message="Todas as músicas que ainda não tocaram vão sair da fila."
        onYes={resetQueue}
        onNo={() => setConfirm(null)}
      />
      <ConfirmModal
        open={confirm === "skip"}
        title="Pular música?"
        message="A música atual para agora e não conta no ranking."
        onYes={skip}
        onNo={() => setConfirm(null)}
      />
      <ConfirmModal
        open={confirm === "end"}
        title="Encerrar a festa?"
        message="Vamos mostrar o campeão e o ranking. Depois você escolhe continuar, abrir uma sala nova ou sair."
        onYes={endParty}
        onNo={() => setConfirm(null)}
      />
    </div>
  );
}
