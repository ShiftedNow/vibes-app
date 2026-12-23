import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { Message, Notification } from "./types";

let n = 0; // channel names must be unique when two screens listen at once

/** "Subscribed" comes a moment before the database feed is really on. This fires when it is, on every (re)connect. */
const whenListening = (ch: RealtimeChannel, onReady?: () => void) =>
  ch.on("system", {}, (p: { extension?: string; status?: string }) => { if (p.extension === "postgres_changes" && p.status === "ok") onReady?.(); });

/** New and refreshed notifications for the signed-in person. Returns a function that stops listening. */
export function watchNotifications(db: SupabaseClient, userId: string, onEvent: (n: Notification) => void, onReady?: () => void): () => void {
  const ch = whenListening(db.channel(`notifications:${userId}:${++n}`), onReady)
    .on("postgres_changes", { event: "*", schema: "public", table: "notifications", filter: `user_id=eq.${userId}` },
      (p) => { if (p.eventType !== "DELETE") onEvent(p.new as Notification); })
    .subscribe();
  return () => { void db.removeChannel(ch); };
}

/** Any message in any of my conversations (the database only sends me my own), for the chat list. */
export function watchInbox(db: SupabaseClient, onEvent: () => void): () => void {
  const ch = whenListening(db.channel(`inbox:${++n}`), onEvent)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages" }, onEvent)
    .subscribe();
  return () => { void db.removeChannel(ch); };
}

export type ChatRoom = { typing: () => void; leave: () => void };
type RoomEvents = {
  onMessage: (m: Message) => void;
  onRead: (userId: string, at: string) => void;
  onTyping: (userId: string) => void;
  onPresent: (userIds: string[]) => void;
  /** Fires on every (re)connect, so the screen can fetch what it missed. */
  onReady?: () => void;
};

/**
 * One open chat. Messages and read receipts come from database changes, which obey Row Level Security.
 * Typing and "here now" use a private channel that only members of the conversation can join.
 */
export function joinChat(db: SupabaseClient, conversationId: string, userId: string, ev: RoomEvents): ChatRoom {
  const changes = whenListening(db.channel(`chat:${conversationId}:${++n}`), ev.onReady)
    .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${conversationId}` }, (p) => ev.onMessage(p.new as Message))
    .on("postgres_changes", { event: "UPDATE", schema: "public", table: "conversation_participants", filter: `conversation_id=eq.${conversationId}` },
      (p) => ev.onRead((p.new as { user_id: string }).user_id, (p.new as { last_read_at: string }).last_read_at))
    .subscribe();

  let room: RealtimeChannel | null = null, left = false, last = 0;
  void db.realtime.setAuth().then(() => {
    if (left) return;
    const r = db.channel(`conversation:${conversationId}`, { config: { private: true, presence: { key: userId } } });
    room = r;
    r.on("broadcast", { event: "typing" }, ({ payload }) => ev.onTyping((payload as { user_id: string }).user_id))
      .on("presence", { event: "sync" }, () => ev.onPresent(Object.keys(r.presenceState())))
      .subscribe((s) => { if (s === "SUBSCRIBED") void r.track({ at: Date.now() }); });
  });
  return {
    typing() {
      if (!room || Date.now() - last < 2000) return;
      last = Date.now();
      void room.send({ type: "broadcast", event: "typing", payload: { user_id: userId } });
    },
    leave() { left = true; void db.removeChannel(changes); if (room) void db.removeChannel(room); },
  };
}
