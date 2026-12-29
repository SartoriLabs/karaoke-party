"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Button, Logo } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";

export function LoginScreen({ client, onLoggedIn }: { client: SupabaseClient; onLoggedIn: () => void }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Não foi possível entrar.");
      const { error: sessionError } = await client.auth.setSession({
        access_token: json.access_token,
        refresh_token: json.refresh_token,
      });
      if (sessionError) throw new Error("Não foi possível entrar.");
      onLoggedIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível entrar.");
      setBusy(false);
    }
  }

  return (
    <main className="relative grid flex-1 place-items-center p-6">
      <ThemeToggle className="absolute right-6 top-6" />
      <form onSubmit={submit} className="flex w-full max-w-sm flex-col gap-4 rounded-3xl border border-line bg-surface p-8 shadow-xl">
        <Logo className="text-center text-3xl" />
        <p className="text-center text-muted">Entre para criar a sala da festa</p>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Usuário</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoComplete="username"
            autoCapitalize="none"
            autoFocus
            required
            className="rounded-xl border border-line bg-bg px-4 py-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/40"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Senha</span>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            required
            className="rounded-xl border border-line bg-bg px-4 py-3 outline-none focus:border-primary focus:ring-2 focus:ring-primary/40"
          />
        </label>
        {error && <p className="rounded-lg bg-pink/15 px-3 py-2 text-center text-sm text-pink" role="alert">{error}</p>}
        <Button type="submit" disabled={busy} className="mt-2">
          {busy ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </main>
  );
}
