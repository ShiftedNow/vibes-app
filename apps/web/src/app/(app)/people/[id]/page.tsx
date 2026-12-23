"use client";
import { CONNECTION_TYPES, distanceLabel, errorMessage, GROUP_PREFERENCES, plural, SOCIAL_STYLES } from "@vibes/shared";
import { Ban, Flag, MapPin, MessageCircle, MoreHorizontal, UserMinus } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { DemoTag, Portrait, Tag } from "@/components/avatar";
import { interestName, ReportSheet, SparkButton, Verified, VibeBanner } from "@/components/people";
import { Button, Confirm, Empty, Menu, Skeleton } from "@/components/ui";
import { PEOPLE_KEYS, useAction, useCatalog, usePerson } from "@/lib/queries";
import { api } from "@/lib/supabase/client";

export default function PersonPage() {
  const { id } = useParams<{ id: string }>(), router = useRouter(), q = usePerson(id), catalog = useCatalog().data;
  const [sheet, setSheet] = useState<"report" | "block" | "remove" | null>(null);
  const refresh = [...PEOPLE_KEYS, ["conversations"], ["plans"], ["my-plans"]];
  const block = useAction(() => api().block(id), { refresh, done: "Blocked. You will not see each other again.", onDone: () => router.replace("/discover") });
  const remove = useAction(() => api().removeConnection(id), { refresh, done: "Connection removed", onDone: () => setSheet(null) });
  if (q.isPending) return <Skeleton className="h-[36rem]" />;
  if (q.isError) return <Empty emoji="🫥" title="This profile is not available" action={<Button asChild><Link href="/discover">Discover people</Link></Button>}>{errorMessage(q.error)}</Empty>;
  const p = q.data, vibe = p.vibes[0];
  return (
    <article className="grid items-start gap-7 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="relative aspect-4/5 overflow-hidden rounded-hero border-[6px] border-white shadow-lift lg:sticky lg:top-24"><Portrait person={p} letter="text-[13rem] opacity-50" /></div>
      <div className="grid gap-5">
        <header className="flex items-start justify-between gap-3">
          <div><h1 className="flex flex-wrap items-center gap-x-3 text-6xl">{p.name} <span className="font-sans text-4xl font-medium text-mute">{p.age}</span><span className="text-3xl"><Verified on={p.verified} /></span></h1>
            <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-mute">{p.online && <Tag className="bg-[#e2f8ee] text-live-text"><i className="size-2 rounded-full bg-live" />Online now</Tag>}<DemoTag show={p.is_demo} />{p.pronouns && <span>{p.pronouns}</span>}{(p.distance_km != null || p.city) && <span className="flex items-center gap-1"><MapPin className="size-4" />{distanceLabel(p.distance_km) ?? p.city}</span>}</p></div>
          {p.relationship !== "self" && <Menu trigger={<Button variant="outline" size="icon" aria-label="More"><MoreHorizontal /></Button>} items={[
            p.relationship === "connected" && { label: "Remove connection", icon: <UserMinus />, onSelect: () => setSheet("remove") }, { label: "Report", icon: <Flag />, onSelect: () => setSheet("report") }, { label: "Block", icon: <Ban />, onSelect: () => setSheet("block"), danger: true }]} />}
        </header>
        <div className="flex flex-wrap gap-2">{p.relationship === "self" ? <Button asChild variant="outline"><Link href="/profile/edit">Edit your profile</Link></Button>
          : p.conversation_id ? <Button asChild><Link href={`/chats/${p.conversation_id}`}><MessageCircle className="size-5" />Message</Link></Button> : <SparkButton person={p} vibe={vibe} relationship={p.relationship} />}</div>
        {p.mutual_connections > 0 && <p className="font-semibold text-hot-text">You have {plural(p.mutual_connections, "connection")} in common</p>}
        {p.vibes.map((v) => <VibeBanner key={v.id} vibe={v} />)}
        {p.bio && <p className="panel p-5 text-lg whitespace-pre-line">{p.bio}</p>}
        {p.prompts.map((x) => <div key={x.question} className="panel p-6"><p className="font-semibold text-mute">{x.question}</p><p className="mt-1.5 font-serif text-[1.85rem] leading-tight italic">{x.answer}</p></div>)}
        <div className="panel grid gap-5 p-6">
          {p.interests.length > 0 && <Row title="Into">{p.interests.map((i) => <Tag key={i} className={p.shared_interests.includes(i) ? "bg-hot-soft text-hot-text" : ""}>{interestName(catalog, i)}</Tag>)}{p.shared_interests.length > 0 && <span className="w-full text-sm text-dim">Pink means you both like it</span>}</Row>}
          {p.favourite_activities.length > 0 && <Row title="Favourite activities">{p.favourite_activities.map((a) => <Tag key={a}>{a}</Tag>)}</Row>}
          {p.favourite_vibes.length > 0 && <Row title="Favourite vibes">{p.favourite_vibes.map((a) => <Tag key={a}>{a}</Tag>)}</Row>}
          <Row title="Here for">{p.connection_types.map((t) => <Tag key={t}>{CONNECTION_TYPES.find((x) => x.value === t)?.label}</Tag>)}</Row>
          {(p.social_style || p.group_preference) && <Row title="Social style">{[SOCIAL_STYLES.find((s) => s.value === p.social_style)?.label, GROUP_PREFERENCES.find((s) => s.value === p.group_preference)?.label].filter(Boolean).map((t) => <Tag key={t}>{t}</Tag>)}</Row>}
        </div>
      </div>
      <ReportSheet type="user" id={p.id} name={p.name} open={sheet === "report"} onOpenChange={(o) => setSheet(o ? "report" : null)} onBlock={() => setSheet("block")} />
      <Confirm open={sheet === "block"} onOpenChange={(o) => setSheet(o ? "block" : null)} title={`Block ${p.name}?`} body="You will not see each other anywhere on Vibes, and your chat closes. We do not tell them." action="Block" loading={block.isPending} onConfirm={() => block.mutate(undefined)} />
      <Confirm open={sheet === "remove"} onOpenChange={(o) => setSheet(o ? "remove" : null)} title="Remove this connection?" body={`Your chat with ${p.name} closes. You can connect again later.`} action="Remove" loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
    </article>
  );
}
const Row = ({ title, children }: { title: string; children: React.ReactNode }) => <div><h2 className="mb-2 font-sans text-sm font-semibold tracking-normal text-mute">{title}</h2><div className="flex flex-wrap gap-2">{children}</div></div>;
