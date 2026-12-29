import type { Participant, QueueItem } from "./types";

/** Singers of a queue item, requester first. */
export function singersOf(item: Pick<QueueItem, "singers">, participants: Participant[]): Participant[] {
  const byId = new Map(participants.map((p) => [p.id, p]));
  return [...item.singers]
    .sort((a, b) => Number(b.is_requester) - Number(a.is_requester))
    .map((s) => byId.get(s.participant_id))
    .filter((p): p is Participant => Boolean(p));
}

/** "Ana", "Ana e Bia", "Ana, Bia e Caio". */
export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`;
}
