"use client";

import { useEffect, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { errorMessage } from "@/lib/supabase/browser";
import type { Room } from "@/lib/types";
import { Button, Logo } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";

type Props = {
  client: SupabaseClient;
  initialTitle?: string;
  onStart: (room: Room) => void;
  onLibrary: () => void;
  onLogout: () => void;
};

export function SetupScreen({ client, initialTitle = "", onStart, onLibrary, onLogout }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openRooms, setOpenRooms] = useState<Room[]>([]);

  useEffect(() => {
    client
      .from("rooms")
      .select("id, code, title, status, current_item_id, admin_id")
      .eq("status", "open")
      .order("created_at", { ascending: false })
      .limit(5)
      .then(({ data }) => setOpenRooms((data ?? []) as Room[]));
  }, [client]);

  async function start(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { data, error: err } = await client.rpc("create_room", { p_title: title });
    if (err) {
      setError(errorMessage(err));
      setBusy(false);
      return;
    }
    onStart(data as Room);
  }

  return (
    <main className="relative grid flex-1 place-items-center p-6">
      <div className="absolute right-6 top-6 flex items-center gap-3">
        <button onClick={onLogout} className="text-sm text-muted underline">Sair</button>
        <ThemeToggle />
      </div>
      <div className="flex w-full max-w-lg flex-col gap-6">
        <Logo className="text-center text-4xl" />
        <form onSubmit={start} className="flex flex-col gap-4 rounded-3xl border border-line bg-surface p-8 shadow-xl">
          <h1 className="text-2xl font-bold">Nova sala</h1>
          <label className="flex flex-col gap-1">
            <span className="text-sm font-semibold">Título da festa</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value.slice(0, 60))}
              placeholder="Ex.: Aniversário da Ana"
              autoFocus
              required
              className="rounded-xl border border-line bg-bg px-4 py-3 text-lg outline-none focus:border-primary focus:ring-2 focus:ring-primary/40"
            />
          </label>
          {error && <p className="rounded-lg bg-pink/15 px-3 py-2 text-center text-sm text-pink" role="alert">{error}</p>}
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button type="submit" variant="gold" disabled={busy || !title.trim()} className="flex-1 text-lg">
              {busy ? "Criando…" : "Iniciar"}
            </Button>
            <Button variant="ghost" onClick={onLibrary} className="flex-1">
              Incluir músicas na biblioteca
            </Button>
          </div>
        </form>

        {openRooms.length > 0 && (
          <div className="rounded-2xl border border-line bg-surface p-5">
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wider text-muted">Salas abertas</h2>
            <ul className="flex flex-col gap-2">
              {openRooms.map((r) => (
                <li key={r.id} className="flex items-center gap-3">
                  <span className="min-w-0 flex-1 truncate">{r.title} <span className="text-muted">· {r.code}</span></span>
                  <Button variant="ghost" className="py-2 text-sm" onClick={() => onStart(r)}>Retomar</Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </main>
  );
}
