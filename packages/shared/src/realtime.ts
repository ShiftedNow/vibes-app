import type { RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import type { Message, Notification } from "./types";

/**
 * Live updates. Each person listens to one private channel, "user:<id>", and the database addresses every
 * update to the people it is for. Everything on screen shares that one channel.
 */
type Listener = {
  onMessage?: (m: Message) => void;
  onNotification?: (n: Notification) => void;
  onRead?: (r: { conversation_id: string; user_id: string; last_read_at: string }) => void;
  /** Fires on every (re)connect, so the screen can fetch what it missed. */
  onReady?: () => void;
};
type Line = { listeners: Set<Listener>; ready: boolean; close: () => void };
const lines = new WeakMap<SupabaseClient, Map<string, Line>>();

function listen(db: SupabaseClient, userId: string, listener: Listener): () => void {
  let mine = lines.get(db);
  if (!mine) lines.set(db, (mine = new Map()));
  let line = mine.get(userId);
  if (!line) {
    let channel: RealtimeChannel | null = null, closed = false;
    const l: Line = { listeners: new Set(), ready: false, close: () => { closed = true; if (channel) void db.removeChannel(channel); } };
    const tell = (fn: (x: Listener) => void) => { for (const x of [...l.listeners]) fn(x); };
    void db.realtime.setAuth().then(() => {
      if (closed) return;
      channel = db.channel(`user:${userId}`, { config: { private: true } })
        .on("broadcast", { event: "message" }, ({ payload }) => tell((x) => x.onMessage?.(payload as Message)))
        .on("broadcast", { event: "notification" }, ({ payload }) => tell((x) => x.onNotification?.(payload as Notification)))
        .on("broadcast", { event: "read" }, ({ payload }) => tell((x) => x.onRead?.(payload as { conversation_id: string; user_id: string; last_read_at: string })))
        .subscribe((s) => { l.ready = s === "SUBSCRIBED"; if (l.ready) tell((x) => x.onReady?.()); });
    });
    mine.set(userId, (line = l));
  }
  const l = line;
  l.listeners.add(listener);
  if (l.ready) listener.onReady?.();
  return () => {
    l.listeners.delete(listener);
    if (l.listeners.size || mine.get(userId) !== l) return;
    mine.delete(userId);
    l.close();
  };
}

/** New and refreshed notifications for the signed-in person. Returns a function that stops listening. */
export const watchNotifications = (db: SupabaseClient, userId: string, onEvent: (n: Notification) => void, onReady?: () => void): (() => void) =>
  listen(db, userId, { onNotification: onEvent, onReady });

/** Any message in any of my conversations, for the chat list. */
export const watchInbox = (db: SupabaseClient, userId: string, onEvent: () => void): (() => void) => listen(db, userId, { onMessage: onEvent, onReady: onEvent });

export type ChatRoom = { typing: () => void; leave: () => void };
type RoomEvents = {
  onMessage: (m: Message) => void;
  onRead: (userId: string, at: string) => void;
  onTyping: (userId: string) => void;
  onPresent: (userIds: string[]) => void;
  /** Fires on every (re)connect, so the screen can fetch what it missed. */
  onReady?: () => void;
};

/** One open chat. Typing and "here now" use a private channel that only members of the conversation can join. */
export function joinChat(db: SupabaseClient, conversationId: string, userId: string, ev: RoomEvents): ChatRoom {
  const stop = listen(db, userId, {
    onMessage: (m) => { if (m.conversation_id === conversationId) ev.onMessage(m); },
    onRead: (r) => { if (r.conversation_id === conversationId) ev.onRead(r.user_id, r.last_read_at); },
    onReady: ev.onReady,
  });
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
    leave() { left = true; stop(); if (room) void db.removeChannel(room); },
  };
}
