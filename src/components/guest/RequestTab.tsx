"use client";

import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { MAX_CO_SINGERS, MAX_PENDING_PER_USER, SUGGESTION_MIN_CHARS } from "@/lib/constants";
import { apiFetch } from "@/lib/supabase/browser";
import { looksLikeUrl, parseYouTubeId } from "@/lib/youtube-url";
import { displayName, type Participant, type QueueItem, type SearchResult, type Song } from "@/lib/types";
import { Button, Modal } from "@/components/ui";

type Props = {
  client: SupabaseClient;
  roomId: string;
  me: Participant;
  queue: QueueItem[];
  participants: Participant[];
  notify: (msg: string, tone?: "info" | "error") => void;
  onAdded: () => void;
};

export function RequestTab({ client, roomId, me, queue, participants, notify, onAdded }: Props) {
  const [text, setText] = useState("");
  const [suggestions, setSuggestions] = useState<Song[]>([]);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [adding, setAdding] = useState<string | null>(null);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [coSingers, setCoSingers] = useState<string[]>([]);

  const isUrl = looksLikeUrl(text);
  const myPending = queue.filter((q) => q.requested_by === me.id).length;
  const limitReached = myPending >= MAX_PENDING_PER_USER;
  const pendingIds = useMemo(() => new Set(queue.map((q) => q.video_id)), [queue]);
  const others = participants.filter((p) => p.id !== me.id);
  const coSingerNames = coSingers
    .map((id) => participants.find((p) => p.id === id))
    .filter((p): p is Participant => Boolean(p));

  // Library suggestions from 5 typed letters (no YouTube quota).
  const term = text.trim();
  const wantsSuggestions = !isUrl && term.length >= SUGGESTION_MIN_CHARS;
  useEffect(() => {
    if (!wantsSuggestions) return;
    const t = setTimeout(async () => {
      const escaped = term.replace(/[%_\\]/g, (c) => `\\${c}`);
      const { data } = await client
        .from("songs")
        .select("video_id, title, thumbnail_url")
        .eq("embeddable", true)
        .ilike("title", `%${escaped}%`)
        .order("title")
        .limit(5);
      setSuggestions((data ?? []) as Song[]);
    }, 250);
    return () => clearTimeout(t);
  }, [client, term, wantsSuggestions]);

  async function search() {
    if (term.length < 2) return notify("Digite o nome da música ou cole um link.", "error");
    setSearching(true);
    try {
      const res = await apiFetch<{ results: SearchResult[] }>(client, `/api/youtube/search?q=${encodeURIComponent(term)}`);
      setResults(res.results);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Falha na busca.", "error");
    } finally {
      setSearching(false);
    }
  }

  async function add(video: string, key: string) {
    if (limitReached) return notify(`Você já tem ${MAX_PENDING_PER_USER} músicas na fila. Espere uma delas tocar.`, "error");
    setAdding(key);
    try {
      await apiFetch(client, "/api/queue/request", {
        body: { room_id: roomId, video, co_singer_ids: coSingers },
      });
      notify("Música adicionada à fila! 🎶");
      setText("");
      setResults(null);
      setSuggestions([]);
      setCoSingers([]);
      onAdded();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Não foi possível adicionar.", "error");
    } finally {
      setAdding(null);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (isUrl) {
      const id = parseYouTubeId(text);
      if (!id) return notify("Esse link não é de um vídeo do YouTube.", "error");
      void add(id, "url");
    } else {
      void search();
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold">Pedir música</h2>
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${limitReached ? "bg-pink text-snow" : "bg-surface-2 text-muted"}`}>
          {myPending}/{MAX_PENDING_PER_USER} na fila
        </span>
      </div>

      <form onSubmit={submit} className="flex gap-2">
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setResults(null);
          }}
          type="search"
          enterKeyHint={isUrl ? "done" : "search"}
          placeholder="Nome da música ou link do YouTube"
          aria-label="Buscar música ou colar link do YouTube"
          className="min-w-0 flex-1 rounded-xl border border-line bg-surface px-4 py-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/40"
        />
        {isUrl ? (
          <Button type="submit" variant="gold" disabled={adding !== null || limitReached}>
            {adding === "url" ? "…" : "Add"}
          </Button>
        ) : (
          <Button type="submit" aria-label="Buscar no YouTube" disabled={searching} className="px-4 text-xl">
            {searching ? "…" : "🔍"}
          </Button>
        )}
      </form>

      <div className="flex items-center gap-2">
        <Button variant="ghost" className="py-2 text-sm" onClick={() => setInviteOpen(true)} disabled={others.length === 0}>
          👥 Convidar
        </Button>
        <span className="min-w-0 flex-1 truncate text-sm text-muted">
          {coSingerNames.length
            ? `Cantando com ${coSingerNames.map(displayName).join(", ")}`
            : others.length
              ? "Chame até 3 pessoas para cantar junto"
              : "Ninguém mais entrou ainda"}
        </span>
      </div>

      {wantsSuggestions && suggestions.length > 0 && !results && (
        <section>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">Na biblioteca</h3>
          <SongList items={suggestions} pendingIds={pendingIds} adding={adding} onAdd={(s) => add(s.video_id, s.video_id)} />
          <p className="mt-2 text-center text-xs text-muted">Não achou? Toque na 🔍 para buscar no YouTube.</p>
        </section>
      )}

      {results && (
        <section>
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-wider text-muted">No YouTube</h3>
          {results.length === 0 ? (
            <p className="text-center text-muted">Nada encontrado. Tente outro nome ou cole o link.</p>
          ) : (
            <SongList items={results} pendingIds={pendingIds} adding={adding} onAdd={(s) => add(s.video_id, s.video_id)} />
          )}
        </section>
      )}

      <Modal open={inviteOpen} title="Convidar para cantar" onClose={() => setInviteOpen(false)}>
        <p className="mb-3 text-sm text-muted">Escolha até {MAX_CO_SINGERS} pessoas. A nota vale para todo mundo.</p>
        <ul className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto">
          {others.map((p) => {
            const checked = coSingers.includes(p.id);
            const full = !checked && coSingers.length >= MAX_CO_SINGERS;
            return (
              <li key={p.id}>
                <label className={`flex items-center gap-3 rounded-xl border px-4 py-3 ${checked ? "border-gold bg-gold/15" : "border-line"} ${full ? "opacity-40" : ""}`}>
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={full}
                    onChange={() =>
                      setCoSingers((cur) => (checked ? cur.filter((id) => id !== p.id) : [...cur, p.id]))
                    }
                    className="size-5 accent-[#5B2EFF]"
                  />
                  <span className="truncate">{displayName(p)}</span>
                </label>
              </li>
            );
          })}
        </ul>
        <Button className="mt-4 w-full" onClick={() => setInviteOpen(false)}>
          Pronto
        </Button>
      </Modal>
    </div>
  );
}

function SongList({
  items,
  pendingIds,
  adding,
  onAdd,
}: {
  items: (Song | SearchResult)[];
  pendingIds: Set<string>;
  adding: string | null;
  onAdd: (s: Song | SearchResult) => void;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((s) => {
        const queued = pendingIds.has(s.video_id);
        return (
          <li key={s.video_id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2">
            {s.thumbnail_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.thumbnail_url} alt="" className="h-14 w-24 shrink-0 rounded-lg object-cover" />
            ) : (
              <div className="grid h-14 w-24 shrink-0 place-items-center rounded-lg bg-surface-2">🎵</div>
            )}
            <div className="min-w-0 flex-1 text-sm font-semibold leading-tight line-clamp-3">{s.title}</div>
            <Button
              variant={queued ? "ghost" : "gold"}
              className="shrink-0 px-3 py-2 text-sm"
              disabled={queued || adding !== null}
              onClick={() => onAdd(s)}
            >
              {adding === s.video_id ? "…" : queued ? "Na fila" : "Add"}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
