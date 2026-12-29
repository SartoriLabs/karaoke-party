"use client";

import { useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { apiFetch } from "@/lib/supabase/browser";
import { Button } from "@/components/ui";
import { ThemeToggle } from "@/components/ThemeToggle";

type Row = {
  line: string;
  video_id: string | null;
  title: string | null;
  thumbnail_url: string | null;
  embeddable: boolean;
  reason: string | null;
};

export function LibraryScreen({ client, onBack }: { client: SupabaseClient; onBack: () => void }) {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<"check" | "save" | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  const green = rows?.filter((r) => r.embeddable && r.video_id) ?? [];

  async function check() {
    setBusy("check");
    setMessage(null);
    try {
      const res = await apiFetch<{ rows: Row[] }>(client, "/api/admin/library/check", { body: { text } });
      setRows(res.rows);
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Falha ao verificar.", tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy("save");
    setMessage(null);
    try {
      const ids = [...new Set(green.map((r) => r.video_id!))];
      const res = await apiFetch<{ saved: number }>(client, "/api/admin/library/save", { body: { video_ids: ids } });
      setMessage({ text: `${res.saved} ${res.saved === 1 ? "música salva" : "músicas salvas"} na biblioteca.`, tone: "ok" });
      setRows(null);
      setText("");
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Falha ao salvar.", tone: "error" });
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="relative mx-auto flex w-full max-w-4xl flex-1 flex-col gap-5 p-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-black">Biblioteca de músicas</h1>
        <ThemeToggle />
      </div>
      <p className="text-muted">Cole links do YouTube, um por linha. Só vídeos que podem tocar fora do YouTube entram na biblioteca.</p>
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setRows(null);
        }}
        rows={8}
        placeholder={"https://www.youtube.com/watch?v=...\nhttps://youtu.be/..."}
        className="rounded-2xl border border-line bg-surface p-4 font-mono text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/40"
      />
      <div className="flex flex-wrap gap-3">
        <Button onClick={check} disabled={!text.trim() || busy !== null}>
          {busy === "check" ? "Verificando…" : "Adicionar"}
        </Button>
        <Button variant="gold" onClick={save} disabled={green.length === 0 || busy !== null}>
          {busy === "save" ? "Salvando…" : `Atualizar biblioteca${green.length ? ` (${green.length})` : ""}`}
        </Button>
        <Button variant="ghost" onClick={onBack}>Voltar</Button>
      </div>
      {message && (
        <p className={`rounded-xl px-4 py-3 font-medium ${message.tone === "ok" ? "bg-gold/20" : "bg-pink/15 text-pink"}`} role="status">
          {message.text}
        </p>
      )}
      {rows && (
        <div className="overflow-hidden rounded-2xl border border-line">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-2 text-xs uppercase tracking-wider text-muted">
              <tr>
                <th className="px-4 py-3">Música</th>
                <th className="w-48 px-4 py-3">Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr
                  key={`${r.line}-${i}`}
                  className={r.embeddable ? "bg-emerald-500/15 text-fg" : "bg-red-500/15 text-fg"}
                >
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      {r.thumbnail_url && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={r.thumbnail_url} alt="" className="h-10 w-16 shrink-0 rounded object-cover" />
                      )}
                      <span className="line-clamp-2 font-medium">{r.title ?? r.line}</span>
                    </div>
                  </td>
                  <td className={`px-4 py-3 font-semibold ${r.embeddable ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"}`}>
                    {r.embeddable ? "✓ Pode tocar" : `✗ ${r.reason}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </main>
  );
}
