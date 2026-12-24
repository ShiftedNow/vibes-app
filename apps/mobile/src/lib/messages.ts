import type { Message } from "@vibes/shared";
/** Newest first, one of each. A saved message replaces the pending copy with the same client id. */
export function mergeMessages(a: Message[], b: Message[]): Message[] {
  const saved = new Set([...a, ...b].filter((m) => !m.pending && !m.failed && m.client_id).map((m) => m.client_id)), all = new Map<string, Message>();
  for (const m of [...a, ...b]) if (!((m.pending || m.failed) && saved.has(m.client_id))) all.set(m.id, m);
  return [...all.values()].sort((x, y) => Date.parse(y.created_at) - Date.parse(x.created_at));
}
