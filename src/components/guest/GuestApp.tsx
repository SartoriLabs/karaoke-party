"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { errorMessage, guestClient } from "@/lib/supabase/browser";
import { useRoomData } from "@/hooks/useRoomData";
import type { Participant } from "@/lib/types";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Spinner, Toast } from "@/components/ui";
import { EntryScreen } from "./EntryScreen";
import { HomeTab } from "./HomeTab";
import { RequestTab } from "./RequestTab";
import { ListTab } from "./ListTab";
import { RankingTab } from "./RankingTab";

type Tab = "home" | "request" | "list" | "ranking";
type RoomInfo = { id: string; code: string; title: string; status: string };

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: "home", label: "Home", icon: "🏠" },
  { id: "request", label: "Pedir", icon: "🎵" },
  { id: "list", label: "Lista", icon: "📋" },
  { id: "ranking", label: "Ranking", icon: "🏆" },
];

export function GuestApp({ code }: { code: string }) {
  const client = guestClient();
  const [boot, setBoot] = useState<"loading" | "notfound" | "error" | "ready">("loading");
  const [info, setInfo] = useState<RoomInfo | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [me, setMe] = useState<Participant | null>(null);
  const [tab, setTab] = useState<Tab>("home");
  const [toast, setToast] = useState<{ msg: string; tone: "info" | "error" } | null>(null);

  const notify = useCallback((msg: string, tone: "info" | "error" = "info") => {
    setToast({ msg, tone });
    setTimeout(() => setToast((t) => (t?.msg === msg ? null : t)), tone === "error" ? 6000 : 3000);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        let { data } = await client.auth.getSession();
        if (!data.session) {
          const res = await client.auth.signInAnonymously();
          if (res.error) throw res.error;
          data = { session: res.data.session! };
        }
        const uid = data.session!.user.id;
        const { data: rooms, error } = await client.rpc("get_room_by_code", { p_code: code });
        if (error) throw error;
        const room = (rooms as RoomInfo[])[0];
        if (cancelled) return;
        if (!room) return setBoot("notfound");
        setUserId(uid);
        setInfo(room);
        const { data: mine } = await client
          .from("participants")
          .select("id, room_id, user_id, name, emoji")
          .eq("room_id", room.id)
          .eq("user_id", uid)
          .maybeSingle();
        if (cancelled) return;
        setMe((mine as Participant | null) ?? null);
        setBoot("ready");
      } catch {
        if (!cancelled) setBoot("error");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [client, code]);

  const data = useRoomData(client, me ? info?.id ?? null : null, {
    onItemUpdate: async (row) => {
      if (row.status !== "failed" || !me || row.requested_by !== me.id) return;
      const { data: song } = await client.from("songs").select("title").eq("video_id", row.video_id).maybeSingle();
      notify(`Não deu para tocar "${song?.title ?? "sua música"}" na TV. Escolha outro vídeo.`, "error");
    },
  });

  // Keep my own row fresh (name/emoji) from the realtime participant list.
  const meLive = useMemo(
    () => (me ? data.participants.find((p) => p.id === me.id) ?? me : null),
    [me, data.participants],
  );

  if (boot === "loading") return <Center><Spinner label="Entrando na festa…" /></Center>;
  if (boot === "error")
    return (
      <Center>
        <p className="text-lg">Não foi possível conectar.</p>
        <button className="mt-4 underline" onClick={() => location.reload()}>Tentar de novo</button>
      </Center>
    );
  if (boot === "notfound" || !info)
    return <Center><p className="text-lg">Sala não encontrada. Escaneie o QR code da TV de novo.</p></Center>;

  const closed = (data.room?.status ?? info.status) === "closed";
  if (closed)
    return (
      <Center>
        <div className="text-6xl">🎉</div>
        <p className="mt-4 text-xl font-bold">Essa festa acabou!</p>
        <p className="mt-2 text-muted">Se rolar uma sala nova, escaneie o novo QR code na TV.</p>
      </Center>
    );

  if (!meLive || !userId)
    return (
      <EntryScreen
        roomTitle={info.title}
        onJoin={async (name, emoji) => {
          const { data: row, error } = await client.rpc("join_room", { p_code: info.code, p_name: name, p_emoji: emoji });
          if (error) throw new Error(errorMessage(error));
          setMe(row as Participant);
        }}
      />
    );

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col">
      <Toast message={toast?.msg ?? null} tone={toast?.tone} />
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-bg/90 px-4 py-3 backdrop-blur">
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold uppercase tracking-wider text-muted">{info.title}</div>
          <div className="truncate font-bold">{meLive.emoji} {meLive.name}</div>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 px-4 pb-28 pt-4">
        {data.loading ? (
          <Spinner />
        ) : tab === "home" ? (
          <HomeTab client={client} roomId={info.id} me={meLive} current={data.current} participants={data.participants} notify={notify} />
        ) : tab === "request" ? (
          <RequestTab client={client} roomId={info.id} me={meLive} queue={data.queue} participants={data.participants} notify={notify} onAdded={() => void data.refresh()} />
        ) : tab === "list" ? (
          <ListTab queue={data.queue} participants={data.participants} meId={meLive.id} />
        ) : (
          <RankingTab client={client} roomId={info.id} version={`${data.current?.id}:${data.current?.status}:${data.current?.vote_count}`} />
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
        <div className="mx-auto grid max-w-lg grid-cols-4">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-current={tab === t.id ? "page" : undefined}
              className={`relative flex flex-col items-center gap-0.5 py-2.5 text-xs font-semibold transition ${
                tab === t.id ? "text-pink" : "text-muted"
              }`}
            >
              <span className={`text-2xl transition ${tab === t.id ? "scale-110" : "opacity-70"}`}>{t.icon}</span>
              {t.label}
              {t.id === "list" && data.queue.length > 0 && (
                <span className="absolute left-1/2 top-1 ml-3 rounded-full bg-gold px-1.5 text-[10px] font-bold text-night">{data.queue.length}</span>
              )}
            </button>
          ))}
        </div>
      </nav>
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center p-8 text-center">
      <ThemeToggle className="absolute right-4 top-4" />
      {children}
    </main>
  );
}
