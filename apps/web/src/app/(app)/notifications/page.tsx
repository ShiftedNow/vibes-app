"use client";
import { notificationPath, timeAgo, type NotificationType } from "@vibes/shared";
import { Bell, CalendarDays, ShieldCheck, Sun } from "lucide-react";
import Link from "next/link";
import { Star } from "@/components/brand";
import { Button, Empty, Skeleton } from "@/components/ui";
import { useAction, useNotifications } from "@/lib/queries";
import { api } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

const icon = (t: NotificationType) => (t.startsWith("spark") ? <Star /> : t.startsWith("plan") ? <CalendarDays className="size-5" /> : t === "vibe_match" ? <Sun className="size-5" /> : t === "safety" ? <ShieldCheck className="size-5" /> : <Bell className="size-5" />);
export default function Notifications() {
  const { data } = useNotifications(), read = useAction((ids?: string[]) => api().markNotificationsRead(ids), { refresh: [["notifications"], ["unread"]] });
  if (!data) return <Skeleton className="h-80" />;
  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="text-6xl">What&apos;s new</h1>{data.some((n) => !n.read_at) && <Button variant="outline" size="sm" onClick={() => read.mutate(undefined)}>Mark all as read</Button>}</div>
      {!data.length ? <Empty emoji="🔔" title="All quiet" action={<Button asChild variant="outline"><Link href="/settings">Choose what you hear about</Link></Button>}>Matches near you, sparks and plan updates land here.</Empty>
        : <ul className="panel divide-y divide-line overflow-hidden">{data.map((n) => (
          <li key={n.id}><Link href={notificationPath(n)} onClick={() => { if (!n.read_at) read.mutate([n.id]); }} className={cn("flex items-start gap-4 p-4 transition hover:bg-sunken", !n.read_at && "bg-hot-soft/60")}>
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-hot-text shadow-soft">{icon(n.type)}</span>
            <span className="min-w-0 flex-1"><b className="block font-semibold">{n.title}</b>{n.body && <span className="block text-mute">{n.body}</span>}<span className="text-sm text-dim">{timeAgo(n.created_at)}</span></span>
            {!n.read_at && <i className="mt-2 size-2.5 shrink-0 rounded-full bg-hot"><span className="sr-only">New</span></i>}</Link></li>))}</ul>}
    </div>
  );
}
