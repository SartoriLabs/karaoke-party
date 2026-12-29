"use client";

import { joinNames, singersOf } from "@/lib/names";
import { displayName, type Participant, type QueueItem } from "@/lib/types";

export function ListTab({ queue, participants, meId }: { queue: QueueItem[]; participants: Participant[]; meId: string }) {
  if (queue.length === 0) {
    return (
      <div className="p-8 text-center text-muted">
        <div className="text-5xl">📭</div>
        <p className="mt-3">A fila está vazia. Que tal pedir uma música?</p>
      </div>
    );
  }
  return (
    <div>
      <h2 className="mb-3 text-lg font-bold">Próximas músicas</h2>
      <ol className="flex flex-col gap-2">
        {queue.map((item, i) => {
          const singers = singersOf(item, participants);
          const mine = singers.some((s) => s.id === meId);
          return (
            <li
              key={item.id}
              className={`flex items-center gap-3 rounded-xl border p-3 ${mine ? "border-pink/60 bg-pink/10" : "border-line bg-surface"}`}
            >
              <span className="w-6 shrink-0 text-center font-black text-muted">{i + 1}</span>
              {item.song?.thumbnail_url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.song.thumbnail_url} alt="" className="h-12 w-20 shrink-0 rounded-md object-cover" />
              )}
              <div className="min-w-0 flex-1">
                <div className="line-clamp-2 text-sm font-semibold leading-tight">{item.song?.title}</div>
                <div className="mt-1 truncate text-xs text-muted">{joinNames(singers.map(displayName))}</div>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
