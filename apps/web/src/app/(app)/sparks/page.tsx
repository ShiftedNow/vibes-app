"use client";
import { timeAgo, type Spark } from "@vibes/shared";
import { MessageCircle } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Avatar, DemoTag } from "@/components/avatar";
import { Star } from "@/components/brand";
import { VibeTag } from "@/components/people";
import { Button, Empty, SectionTitle, Skeleton } from "@/components/ui";
import { PEOPLE_KEYS, useAction, useSparks } from "@/lib/queries";
import { api } from "@/lib/supabase/client";

export default function Sparks() {
  const { data } = useSparks();
  if (!data) return <Skeleton className="h-80" />;
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">Sparks</h1>
      <SectionTitle>Waiting for you</SectionTitle>
      {data.received.length ? <div className="grid gap-3">{data.received.map((s) => <Received key={s.id} s={s} />)}</div> : <Empty icon={<Star />} title="No sparks right now" action={<Button asChild><Link href="/discover">Find someone</Link></Button>}>When somebody wants to connect with you, it shows up here.</Empty>}
      {data.sent.length > 0 && <><SectionTitle aside="They have not answered yet">You sent</SectionTitle><div className="grid gap-3">{data.sent.map((s) => <Sent key={s.id} s={s} />)}</div></>}
      {data.connections.length > 0 && <><SectionTitle>Your connections</SectionTitle><div className="grid gap-3 sm:grid-cols-2">{data.connections.map((c) => (
        <div key={c.id} className="panel flex items-center gap-3 p-3.5"><Link href={`/people/${c.id}`} className="flex min-w-0 flex-1 items-center gap-3"><Avatar person={c} size={52} online={c.online} /><span className="min-w-0"><b className="block truncate font-semibold">{c.name}, {c.age}</b><DemoTag show={c.is_demo} /></span></Link>
          {c.conversation_id && <Button asChild variant="outline" size="icon"><Link href={`/chats/${c.conversation_id}`} aria-label={`Message ${c.name}`}><MessageCircle className="size-5" /></Link></Button>}</div>))}</div></>}
    </div>
  );
}
const Who = ({ s }: { s: Spark }) => <Link href={`/people/${s.person.id}`} className="flex items-center gap-3"><Avatar person={s.person} size={56} online={s.person.online} /><span><b className="flex items-center gap-2 text-lg font-semibold">{s.person.name}, {s.person.age}<DemoTag show={s.person.is_demo} /></b><span className="text-sm text-dim">{timeAgo(s.created_at)}</span></span></Link>;
function Received({ s }: { s: Spark }) {
  const router = useRouter();
  const answer = useAction((yes: boolean) => api().respondSpark(s.id, yes), { refresh: [...PEOPLE_KEYS, ["conversations"], ["notifications"]], onDone: (r) => { if (r.conversation_id) router.push(`/chats/${r.conversation_id}`); } });
  return <article className="panel grid gap-4 p-5" aria-label={`Spark from ${s.person.name}`}><Who s={s} />{s.message && <p className="text-lg">{s.message}</p>}{s.vibe && <div><VibeTag vibe={s.vibe} /></div>}
    <div className="flex flex-wrap gap-2"><Button loading={answer.isPending} onClick={() => answer.mutate(true)}>Accept and chat</Button><Button variant="ghost" disabled={answer.isPending} onClick={() => answer.mutate(false)}>Not for me</Button></div></article>;
}
function Sent({ s }: { s: Spark }) {
  const take = useAction(() => api().withdrawSpark(s.id), { refresh: PEOPLE_KEYS, done: "Spark withdrawn" });
  return <article className="panel flex flex-wrap items-center justify-between gap-3 p-4"><Who s={s} /><Button variant="outline" size="sm" loading={take.isPending} onClick={() => take.mutate(undefined)}>Withdraw</Button></article>;
}
