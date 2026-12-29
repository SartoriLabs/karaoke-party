"use client";

import { useState } from "react";
import { DEFAULT_GUEST_EMOJI, GUEST_EMOJIS, NAME_MAX_LENGTH } from "@/lib/constants";
import { normalizeName, sanitizeNameInput, validateName } from "@/lib/validation";
import { Button, Logo } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";

export function EntryScreen({
  roomTitle,
  onJoin,
}: {
  roomTitle: string;
  onJoin: (name: string, emoji: string) => Promise<void>;
}) {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState<string>(DEFAULT_GUEST_EMOJI);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const problem = validateName(name);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      await onJoin(normalizeName(name), emoji);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível entrar.");
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 py-6">
      <div className="flex items-center justify-between">
        <Logo className="text-xl" />
        <ThemeToggle />
      </div>
      <form onSubmit={submit} className="mt-8 flex flex-1 flex-col gap-6">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-muted">Você foi convidado para</p>
          <h1 className="mt-1 text-3xl font-black">{roomTitle}</h1>
        </div>

        <label className="flex flex-col gap-2">
          <span className="font-semibold">Seu nome</span>
          <input
            value={name}
            onChange={(e) => {
              setName(sanitizeNameInput(e.target.value));
              setError(null);
            }}
            maxLength={NAME_MAX_LENGTH}
            autoComplete="nickname"
            enterKeyHint="go"
            placeholder="Como a galera te chama?"
            className="rounded-xl border border-line bg-surface px-4 py-3 text-lg outline-none focus:border-primary focus:ring-2 focus:ring-primary/40"
          />
          <span className="self-end text-xs text-muted">{name.length}/{NAME_MAX_LENGTH}</span>
        </label>

        <fieldset>
          <legend className="mb-2 font-semibold">Escolha seu emoji</legend>
          <div className="grid grid-cols-5 gap-2">
            {GUEST_EMOJIS.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => setEmoji(e)}
                aria-pressed={emoji === e}
                aria-label={`Emoji ${e}`}
                className={`aspect-square rounded-2xl border-2 text-3xl transition active:scale-95 ${
                  emoji === e ? "border-gold bg-gold/20 scale-105" : "border-line bg-surface"
                }`}
              >
                {e}
              </button>
            ))}
          </div>
        </fieldset>

        <div className="rounded-xl bg-surface-2 px-4 py-3 text-center text-lg">
          Você vai aparecer como <strong>{emoji} {normalizeName(name) || "Seu nome"}</strong>
        </div>

        {error && <p className="rounded-lg bg-pink/15 px-3 py-2 text-center text-pink" role="alert">{error}</p>}

        <Button type="submit" variant="gold" className="mt-auto py-4 text-lg" disabled={busy}>
          {busy ? "Entrando…" : "Entrar na Festa 🎉"}
        </Button>
      </form>
    </main>
  );
}
