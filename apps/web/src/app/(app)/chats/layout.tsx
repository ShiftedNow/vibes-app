"use client";
import { planTime, timeAgo, type Conversation } from "@vibes/shared";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { Skeleton } from "@/components/ui";
import { VibeTile } from "@/components/vibe-icon";
import { useConversations, useMe } from "@/lib/queries";
import { cn } from "@/lib/utils";

export default function ChatsLayout({ children }: { children: React.ReactNode }) {
  const path = usePathname(), { data } = useConversations(), open = path !== "/chats";
  return (
    <div className="grid gap-6 md:h-[calc(100svh-9.5rem)] md:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <section aria-label="Your chats" className={cn("flex min-h-0 flex-col", open && "max-md:hidden")}>
        <h1 className="mb-4 text-3xl">Chats</h1>
        {!data ? <Skeleton className="h-60" /> : data.length > 0 && <ul className="grid min-h-0 grid-cols-1 content-start gap-0.5 md:overflow-y-auto md:pr-1">{data.map((c) => <Row key={c.id} c={c} active={path === `/chats/${c.id}`} />)}</ul>}
        {data?.length === 0 && <p className="text-mute md:hidden">Nothing yet. A chat opens when someone accepts a spark, or when you join a plan.</p>}
      </section>
      <section className={cn("min-h-0", !open && "max-md:hidden")}>{children}</section>
    </div>
  );
}
function Row({ c, active }: { c: Conversation; active: boolean }) {
  const me = useMe().data!, m = c.last_message;
  const text = !m ? "Say hi" : m.sender_id === me.id ? `You: ${m.body}` : c.kind === "plan" && m.sender_name ? `${m.sender_name}: ${m.body}` : m.body;
  return (
    <li><Link href={`/chats/${c.id}`} aria-current={active ? "page" : undefined} className={cn("flex items-center gap-3 rounded-xl p-3 transition", active ? "bg-white shadow-soft ring-1 ring-line" : "hover:bg-ink/4")}>
      {c.person ? <Avatar person={c.person} size={48} online={c.person.online} /> : <VibeTile category={c.plan!.category} className="size-12" />}
      <span className="min-w-0 flex-1"><b className="flex items-baseline justify-between gap-2 font-semibold"><span className="truncate">{c.person?.name ?? c.plan!.title}</span><span className="shrink-0 text-xs font-normal text-dim">{timeAgo(m?.created_at ?? c.last_message_at)}</span></b>
        {c.plan && <span className="block truncate text-xs font-semibold text-hot-text">{c.plan.status === "cancelled" ? "Cancelled" : planTime(c.plan.starts_at)}</span>}
        <span className={cn("block truncate text-sm", c.unread ? "font-semibold text-ink" : "text-mute")}>{text}</span></span>
      {c.unread > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-hot-text px-1.5 text-xs font-bold text-white">{c.unread}<span className="sr-only"> new messages</span></span>}
    </Link></li>
  );
}
