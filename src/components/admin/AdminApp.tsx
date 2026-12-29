"use client";

import { useCallback, useEffect, useState } from "react";
import { adminClient } from "@/lib/supabase/browser";
import type { Room } from "@/lib/types";
import { Spinner } from "@/components/ui";
import { LoginScreen } from "./LoginScreen";
import { SetupScreen } from "./SetupScreen";
import { LibraryScreen } from "./LibraryScreen";
import { TvRoom } from "./TvRoom";

type View =
  | { name: "loading" }
  | { name: "login" }
  | { name: "setup"; title?: string }
  | { name: "library" }
  | { name: "room"; room: Room };

const ROOM_KEY = "kp-admin-room";

export function AdminApp() {
  const client = adminClient();
  const [view, setView] = useState<View>({ name: "loading" });

  const enterRoom = useCallback((room: Room) => {
    localStorage.setItem(ROOM_KEY, room.id);
    setView({ name: "room", room });
  }, []);

  const afterLogin = useCallback(async () => {
    const { data: admin } = await client.from("admins").select("user_id").maybeSingle();
    if (!admin) {
      await client.auth.signOut();
      return setView({ name: "login" });
    }
    // Resume the room this TV was showing (e.g. after a page reload).
    const saved = localStorage.getItem(ROOM_KEY);
    if (saved) {
      const { data: room } = await client
        .from("rooms")
        .select("id, code, title, status, current_item_id, admin_id")
        .eq("id", saved)
        .eq("status", "open")
        .maybeSingle();
      if (room) return setView({ name: "room", room: room as Room });
      localStorage.removeItem(ROOM_KEY);
    }
    setView({ name: "setup" });
  }, [client]);

  useEffect(() => {
    let cancelled = false;
    client.auth.getSession().then(({ data }) => {
      if (cancelled) return;
      if (data.session) void afterLogin();
      else setView({ name: "login" });
    });
    return () => {
      cancelled = true;
    };
  }, [client, afterLogin]);

  async function logout() {
    localStorage.removeItem(ROOM_KEY);
    await client.auth.signOut();
    setView({ name: "login" });
  }

  switch (view.name) {
    case "loading":
      return <main className="grid flex-1 place-items-center"><Spinner /></main>;
    case "login":
      return <LoginScreen client={client} onLoggedIn={afterLogin} />;
    case "setup":
      return (
        <SetupScreen
          client={client}
          initialTitle={view.title}
          onStart={enterRoom}
          onLibrary={() => setView({ name: "library" })}
          onLogout={logout}
        />
      );
    case "library":
      return <LibraryScreen client={client} onBack={() => setView({ name: "setup" })} />;
    case "room":
      return (
        <TvRoom
          client={client}
          room={view.room}
          onNewRoom={() => {
            localStorage.removeItem(ROOM_KEY);
            setView({ name: "setup", title: view.room.title });
          }}
          onExit={logout}
        />
      );
  }
}
