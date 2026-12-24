"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { clockTime, dayLabel, errorMessage, icebreakersFor, joinChat, MESSAGE_PAGE, planTime, plural, type ChatRoom as Room, type Message, type PersonCard } from "@vibes/shared";
import { ArrowLeft, Bell, BellOff, Flag, MoreHorizontal, SendHorizontal, Trash2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Avatar } from "./avatar";
import { ReportSheet, VibeTag } from "./people";
import { Button, Empty, Menu, Skeleton } from "./ui";
import { useAction, useMe } from "@/lib/queries";
import { api, supabase } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

/** Oldest first, one of each. A saved message replaces the pending copy with the same client id. */
const merge = (a: Message[], b: Message[]) => {
  const saved = new Set([...a, ...b].filter((m) => !m.pending && !m.failed && m.client_id).map((m) => m.client_id));
  const all = new Map<string, Message>();
  for (const m of [...a, ...b]) if (!((m.pending || m.failed) && saved.has(m.client_id))) all.set(m.id, m);
  return [...all.values()].sort((x, y) => Date.parse(x.created_at) - Date.parse(y.created_at));
};

export function ChatRoom({ id }: { id: string }) {
  const me = useMe().data!, qc = useQueryClient();
  const info = useQuery({ queryKey: ["conversation", id], queryFn: () => api().conversation(id) });
  const [messages, setMessages] = useState<Message[]>([]), [loaded, setLoaded] = useState(false), [more, setMore] = useState(false), [error, setError] = useState<string>();
  const [text, setText] = useState(""), [typing, setTyping] = useState<string | null>(null), [present, setPresent] = useState<string[]>([]), [readAt, setReadAt] = useState<string | null>(null);
  const [reporting, setReporting] = useState<Message | null>(null);
  const room = useRef<Room | null>(null), list = useRef<HTMLDivElement>(null), stick = useRef(true), anchor = useRef<number | null>(null);
  const add = useCallback((m: Message[]) => setMessages((old) => merge(old, m)), []);

  const markRead = useCallback(() => {
    if (document.visibilityState !== "visible") return;
    void api().markConversationRead(id).then(() => { for (const k of ["unread", "conversations"]) void qc.invalidateQueries({ queryKey: [k] }); }).catch(() => {});
  }, [id, qc]);

  useEffect(() => {
    let off = false, quiet: ReturnType<typeof setTimeout>;
    const load = () => api().messages(id).then((page) => { if (off) return; add(page); setLoaded((was) => { if (!was) setMore(page.length === MESSAGE_PAGE); return true; }); markRead(); }).catch((e) => { if (!off) setError(errorMessage(e)); });
    void load();
    void supabase().realtime.setAuth().then(() => {
      if (off) return;
      room.current = joinChat(supabase(), id, me.id, {
        onMessage: (m) => { add([m]); if (m.sender_id !== me.id) { setTyping(null); markRead(); } },
        onRead: (u, at) => { if (u !== me.id) setReadAt(at); },
        onTyping: (u) => { if (u === me.id) return; setTyping(u); clearTimeout(quiet); quiet = setTimeout(() => setTyping(null), 3500); },
        onPresent: setPresent,
        onReady: () => void load(), // fills any gap after a dropped connection
      });
    });
    document.addEventListener("visibilitychange", markRead);
    return () => { off = true; clearTimeout(quiet); room.current?.leave(); room.current = null; document.removeEventListener("visibilitychange", markRead); };
  }, [id, me.id, add, markRead]);

  // Stay at the bottom for new messages; keep your place when older ones load above.
  useLayoutEffect(() => {
    const el = list.current; if (!el) return;
    if (anchor.current !== null) { el.scrollTop = el.scrollHeight - anchor.current; anchor.current = null; } else if (stick.current) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);

  async function older() {
    const first = messages.find((m) => !m.pending && !m.failed); if (!first) return;
    try { const page = await api().messages(id, first); anchor.current = (list.current?.scrollHeight ?? 0) - (list.current?.scrollTop ?? 0); setMore(page.length === MESSAGE_PAGE); add(page); } catch (e) { toast.error(errorMessage(e)); }
  }
  async function send(body: string, retry?: Message) {
    body = body.trim(); if (!body) return;
    const cid = retry?.client_id ?? crypto.randomUUID();
    const draft: Message = { id: cid, client_id: cid, conversation_id: id, sender_id: me.id, body, created_at: new Date().toISOString(), pending: true };
    stick.current = true; add([draft]); if (!retry) setText("");
    try { add([await api().sendMessage(id, body, cid)]); void qc.invalidateQueries({ queryKey: ["conversations"] }); }
    catch (e) { add([{ ...draft, pending: false, failed: true }]); toast.error(errorMessage(e)); }
  }
  const mute = useAction((m: boolean) => api().muteConversation(id, m), { refresh: [["conversation", id]], done: (_, m) => (m ? "Muted" : "Notifications are back on") });
  const remove = useAction((m: string) => api().deleteMessage(m), { onDone: (_, m) => setMessages((old) => old.filter((x) => x.id !== m)) });

  const c = info.data, theyRead = readAt ?? c?.their_last_read_at;
  const lastMine = useMemo(() => messages.findLast((m) => m.sender_id === me.id && !m.pending && !m.failed), [messages, me.id]);
  if (info.isPending) return <Skeleton className="h-full min-h-96" />;
  if (!c) return <Empty emoji="🫥" title="This chat is not available" action={<Button asChild><Link href="/chats">Back to chats</Link></Button>}>It may have been closed, or you may have left the plan.</Empty>;
  const who = (u: string | null): PersonCard | undefined => (u ? c.members?.[u] ?? (c.person?.id === u ? c.person : undefined) : undefined);
  const said = messages.some((m) => m.sender_id === me.id), here = c.person && (present.includes(c.person.id) || c.person.online);

  return (
    <div className="flex h-svh flex-col overflow-hidden bg-card md:h-full md:rounded-card md:border md:border-line md:shadow-soft">
      <header className="flex items-center gap-3 border-b border-line p-3 pt-[max(.75rem,env(safe-area-inset-top))]">
        <Link href="/chats" aria-label="Back to chats" className="grid size-11 place-items-center rounded-full text-mute md:hidden"><ArrowLeft /></Link>
        <Link href={c.person ? `/people/${c.person.id}` : `/plans/${c.plan!.id}`} className="flex min-w-0 flex-1 items-center gap-3">
          {c.person ? <Avatar person={c.person} online={!!here} /> : <span className="grid size-11 shrink-0 place-items-center rounded-2xl text-xl" style={{ background: `linear-gradient(135deg, ${c.plan!.color1}, ${c.plan!.color2})` }}>{c.plan!.emoji}</span>}
          <span className="min-w-0"><b className="block truncate font-semibold">{c.person ? `${c.person.name}, ${c.person.age}` : c.plan!.title}</b><span className="block truncate text-sm text-mute">{c.person ? (here ? "Online now" : "Offline") : `${planTime(c.plan!.starts_at)} · ${plural(c.plan!.going, "person", "people")}`}</span></span></Link>
        <Menu trigger={<Button variant="ghost" size="icon" aria-label="Chat options"><MoreHorizontal /></Button>} items={[{ label: c.muted ? "Unmute" : "Mute", icon: c.muted ? <Bell /> : <BellOff />, onSelect: () => mute.mutate(!c.muted) }]} />
      </header>
      <div ref={list} role="log" aria-label="Messages" onScroll={(e) => { const t = e.currentTarget; stick.current = t.scrollHeight - t.scrollTop - t.clientHeight < 80; }} className="grid flex-1 content-start gap-1.5 overflow-y-auto bg-[#fbf7f5] p-4">
        {more && <Button variant="outline" size="sm" className="justify-self-center" onClick={older}>Earlier messages</Button>}
        {error && <p role="alert" className="text-center text-danger">{error}</p>}
        {!loaded && !error && <Skeleton className="h-24 w-2/3" />}
        {c.vibe && !said && loaded && <div className="mb-2 justify-self-center"><VibeTag vibe={c.vibe} /></div>}
        {messages.map((m, i) => {
          const prev = messages[i - 1], mine = m.sender_id === me.id, day = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString(), first = day || prev.sender_id !== m.sender_id;
          return <div key={m.client_id ?? m.id} className="contents">
            {day && <p className="my-3 justify-self-center text-xs font-semibold text-dim">{dayLabel(new Date(m.created_at)).replace("Tonight", "Today")}</p>}
            {!m.sender_id ? <p className="justify-self-center py-1 text-center text-sm text-dim">{m.body}</p> : (
              <div className={cn("group flex max-w-[85%] items-end gap-1.5", mine ? "flex-row-reverse justify-self-end" : "justify-self-start", first && "mt-2")}>
                {c.kind === "plan" && !mine && <span className="w-7 shrink-0">{first && who(m.sender_id) && <Avatar person={who(m.sender_id)!} size={28} />}</span>}
                <div className={cn("animate-msg rounded-[1.25rem] px-4 py-2.5 text-[15px]", mine ? "rounded-br-md bg-[#d11f4e] text-white" : "rounded-bl-md border border-line bg-white", m.pending && "opacity-60")}>
                  {c.kind === "plan" && !mine && first && <b className="block text-[13px] font-semibold text-hot-text">{who(m.sender_id)?.name ?? "Someone who left"}</b>}
                  <p className="break-words whitespace-pre-wrap">{m.body}</p><time dateTime={m.created_at} className={cn("block text-right text-[11px]", mine ? "text-white/85" : "text-dim")}>{clockTime(m.created_at)}</time></div>
                {m.failed ? <button type="button" onClick={() => void send(m.body, m)} className="py-2 text-sm font-semibold text-danger">Not sent. Retry</button>
                  : !m.pending && <Menu trigger={<button type="button" aria-label="Message options" className="grid size-9 shrink-0 place-items-center rounded-full text-dim opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(hover:none)]:opacity-60"><MoreHorizontal className="size-4" /></button>} items={mine ? [{ label: "Delete", icon: <Trash2 />, danger: true, onSelect: () => remove.mutate(m.id) }] : [{ label: "Report message", icon: <Flag />, onSelect: () => setReporting(m) }]} />}
              </div>)}
            {c.kind === "direct" && lastMine?.id === m.id && theyRead && Date.parse(theyRead) >= Date.parse(m.created_at) && <p className="justify-self-end pr-2 text-xs font-semibold text-dim">Seen</p>}
          </div>;
        })}
        {typing && <p role="status" className="mt-1 flex items-center gap-2 text-sm text-dim"><span className="flex gap-1 rounded-full border border-line bg-white px-3 py-2.5">{[0, 1, 2].map((d) => <i key={d} className="size-1.5 animate-bounce rounded-full bg-dim" style={{ animationDelay: `${d * 120}ms` }} />)}</span>{who(typing)?.name ?? "Someone"} is typing</p>}
      </div>
      {c.can_send ? <>
        {loaded && !said && <div className="no-bar flex gap-2 overflow-x-auto px-4 pt-3" aria-label="Openers">{icebreakersFor(c.vibe?.category ?? c.plan?.category).map((t) => <button key={t} type="button" onClick={() => setText(t)} className="shrink-0 rounded-full bg-hot-soft px-4 py-2 text-sm font-semibold text-hot-text">{t}</button>)}</div>}
        <form onSubmit={(e) => { e.preventDefault(); void send(text); }} className="flex items-end gap-2 p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
          <textarea aria-label="Message" rows={1} maxLength={2000} value={text} placeholder="Write something warm..." className="field max-h-36 field-sizing-content resize-none"
            onChange={(e) => { setText(e.target.value); if (e.target.value) room.current?.typing(); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(text); } }} />
          <Button type="submit" size="icon" className="size-12" aria-label="Send" disabled={!text.trim()}><SendHorizontal className="size-5" /></Button>
        </form></> : <p className="p-5 text-center text-mute">This chat is closed.</p>}
      {reporting && <ReportSheet type="message" id={reporting.id} name="this message" open onOpenChange={(o) => { if (!o) setReporting(null); }} />}
    </div>
  );
}
