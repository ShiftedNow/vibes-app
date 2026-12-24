"use client";
import { useQuery } from "@tanstack/react-query";
import { distanceLabel, errorMessage, planTime, plural, clockTime, type PlanDetail } from "@vibes/shared";
import { CalendarDays, Check, Flag, Heart, Lock, MapPin, MessageCircle, MoreHorizontal, Pencil, Users, X } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Avatar, DemoTag, Faces } from "@/components/avatar";
import { ReportSheet, Verified } from "@/components/people";
import { planBadge, planBg } from "@/components/plan-card";
import { Button, Confirm, Empty, Field, Menu, Sheet, Skeleton } from "@/components/ui";
import { PLAN_KEYS, useAction, usePlan } from "@/lib/queries";
import { api } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export default function PlanPage() {
  const { id } = useParams<{ id: string }>(), q = usePlan(id);
  if (q.isPending) return <Skeleton className="h-[34rem]" />;
  if (q.isError) return <Empty emoji="🫥" title="This plan is not available" action={<Button asChild><Link href="/plans">See other plans</Link></Button>}>{errorMessage(q.error)}</Empty>;
  return <Detail p={q.data} />;
}
function Detail({ p }: { p: PlanDetail }) {
  const router = useRouter(), refresh = PLAN_KEYS;
  const [sheet, setSheet] = useState<"join" | "leave" | "cancel" | "report" | "invite" | null>(null), [note, setNote] = useState("");
  const close = () => setSheet(null), toggle = (s: NonNullable<typeof sheet>) => (o: boolean) => setSheet(o ? s : null);
  const join = useAction(() => api().joinPlan(p.id, note), { refresh, onDone: close, done: (r) => (r.my_status === "approved" ? "You're in! The meeting point and group chat are open" : `${p.host.name} will get your request`) });
  const leave = useAction(() => api().leavePlan(p.id), { refresh, onDone: () => { close(); router.push("/plans"); }, done: "You left the plan" });
  const cancel = useAction(() => api().cancelPlan(p.id, note), { refresh, onDone: close, done: "Plan cancelled. Everyone has been told." });
  const like = useAction(() => api().togglePlanInterest(p.id), { refresh });
  const answer = useAction((a: { user: string; yes: boolean }) => api().respondToRequest(p.id, a.user, a.yes), { refresh });
  const drop = useAction((u: string) => api().removeFromPlan(p.id, u), { refresh, done: "Removed from the plan" });
  const live = p.status === "scheduled", going = p.my_status === "approved", full = p.going >= p.max_participants, badge = planBadge(p);
  const end = new Date(p.ends_at), sameDay = end.getTime() - Date.parse(p.starts_at) < 20 * 3600_000;

  return (
    <article className="mx-auto max-w-4xl">
      <header className="relative flex min-h-80 flex-col justify-end overflow-hidden rounded-hero p-[clamp(1.5rem,4vw,2.75rem)] text-white shadow-lift" style={{ background: planBg(p) }}>
        <span aria-hidden className="absolute -top-4 right-2 text-[13rem] leading-none opacity-30">{p.emoji}</span>
        <div className="relative"><p className="flex flex-wrap gap-2 text-sm font-bold"><span className="rounded-full bg-black/30 px-3 py-1">{p.category_name}</span>{badge && <span className="rounded-full bg-white px-3 py-1 text-ink">{badge}</span>}<DemoTag show={p.host.is_demo} /></p>
          <h1 className="mt-4 text-[clamp(2.75rem,7vw,4.75rem)]">{p.title}</h1>
          <Link href={`/people/${p.host.id}`} className="mt-5 inline-flex items-center gap-3 font-semibold"><Avatar person={p.host} ring online={p.host.online} />{p.is_host ? "Hosted by you" : `Hosted by ${p.host.name}, ${p.host.age}`}{p.host.verified && <span className="rounded-full bg-white p-0.5"><Verified on /></span>}</Link></div>
      </header>
      {p.status === "cancelled" && <p className="mt-5 rounded-2xl bg-hot-soft px-5 py-4 font-semibold text-danger">This plan was cancelled{p.cancel_reason && `: ${p.cancel_reason}`}</p>}
      {p.my_status === "requested" && live && <p className="mt-5 rounded-2xl bg-[#fff3cd] px-5 py-4 text-[#6b4e00]">You asked to join. We will tell you as soon as {p.host.name} answers.</p>}

      <div className="mt-6 grid items-start gap-5 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="grid gap-5">
          <div className="panel grid gap-4 p-6">
            <Line icon={<CalendarDays />}><b className="font-semibold">{planTime(p.starts_at)}</b><span className="block text-mute">until {sameDay ? clockTime(p.ends_at) : planTime(p.ends_at)}</span></Line>
            <Line icon={<MapPin />}><b className="font-semibold">{p.area_label}</b>{p.distance_km != null && <span className="block text-mute">{distanceLabel(p.distance_km)}</span>}</Line>
            {p.private ? <div className="rounded-2xl bg-[#e2f8ee] p-4 text-[#0b5533]"><p className="flex items-center gap-2 text-sm font-semibold"><Lock className="size-4" />Only people who are going see this</p><p className="mt-1.5 text-lg font-semibold">{p.private.meeting_point ?? "No meeting point yet. Agree on one in the chat."}</p>{p.private.meeting_notes && <p>{p.private.meeting_notes}</p>}</div>
              : <Line icon={<Lock />}><span className="text-mute">You see the exact meeting point once you are in.</span></Line>}
            {p.description && <p className="border-t border-line pt-4 text-lg whitespace-pre-line">{p.description}</p>}
          </div>
          {!!p.requests?.length && live && <section className="panel p-6"><h2 className="mb-4 text-3xl">Want to join</h2><ul className="grid gap-4">{p.requests.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3"><Link href={`/people/${r.id}`} className="flex min-w-0 flex-1 items-center gap-3"><Avatar person={r} size={52} /><span className="min-w-0"><b className="font-semibold">{r.name}, {r.age}</b>{r.note && <span className="block text-mute">{r.note}</span>}</span></Link>
              <Button size="sm" disabled={full} loading={answer.isPending} onClick={() => answer.mutate({ user: r.id, yes: true })} aria-label={`Approve ${r.name}`}><Check className="size-4" />Approve</Button><Button size="sm" variant="ghost" onClick={() => answer.mutate({ user: r.id, yes: false })} aria-label={`Decline ${r.name}`}>Decline</Button></li>))}</ul>{full && <p className="mt-3 text-sm text-dim">The plan is full. Make the group bigger to let more people in.</p>}</section>}
        </div>
        <aside className="grid gap-5 md:sticky md:top-24">
          <div className="panel grid gap-4 p-6">
            <Line icon={<Users />}><b className="font-semibold">{p.going} of {p.max_participants} going</b><span className="block text-mute">{full ? "Full" : `${plural(p.max_participants - p.going, "spot")} left`}{p.interested > 0 && ` · ${p.interested} interested`}</span></Line>
            {p.participants ? <ul className="grid gap-1">{p.participants.map((x) => <li key={x.id} className="flex items-center gap-2"><Link href={`/people/${x.id}`} className="flex min-h-11 min-w-0 flex-1 items-center gap-3"><Avatar person={x} size={38} online={x.online} /><span className="truncate font-semibold">{x.name}</span>{x.role === "host" && <span className="text-sm text-dim">Host</span>}</Link>{p.is_host && x.role !== "host" && live && <button type="button" aria-label={`Remove ${x.name}`} onClick={() => drop.mutate(x.id)} className="grid size-10 place-items-center rounded-full text-dim hover:bg-sunken"><X className="size-4" /></button>}</li>)}</ul>
              : p.friends_going.length > 0 && <p className="flex items-center gap-2 text-sm font-semibold"><Faces people={p.friends_going} />{p.friends_going.map((x) => x.name).join(", ")} {p.friends_going.length === 1 ? "is" : "are"} going</p>}
            {p.conversation_id && <Button asChild variant={p.is_host ? "primary" : "dark"}><Link href={`/chats/${p.conversation_id}`}><MessageCircle className="size-5" />Group chat</Link></Button>}
            {live && p.is_host && <><Button variant="outline" onClick={() => setSheet("invite")}>Invite people</Button><Button asChild variant="outline"><Link href={`/plans/${p.id}/edit`}><Pencil className="size-4" />Edit</Link></Button></>}
            {live && !p.is_host && !going && p.my_status !== "requested" && <Button size="lg" disabled={full || p.my_status === "declined" || p.my_status === "removed"} loading={join.isPending} onClick={() => (p.my_status === "invited" || !p.approval_required ? join.mutate(undefined) : setSheet("join"))}>{full ? "Full" : p.my_status === "invited" ? "Accept invite" : p.approval_required ? "Ask to join" : "Join"}</Button>}
            {live && !p.is_host && !p.my_status && <Button variant="outline" aria-pressed={p.i_am_interested} loading={like.isPending} onClick={() => like.mutate(undefined)}><Heart className={cn("size-4.5", p.i_am_interested && "fill-hot text-hot")} />{p.i_am_interested ? "Interested" : "I'm interested"}</Button>}
            <div className="flex items-center justify-between">{live && (going || p.my_status === "requested" || p.my_status === "invited") && !p.is_host ? <Button variant="ghost" size="sm" onClick={() => setSheet("leave")}>{going ? "Leave plan" : p.my_status === "invited" ? "Decline invite" : "Take back request"}</Button> : live && p.is_host ? <Button variant="ghost" size="sm" className="text-danger" onClick={() => setSheet("cancel")}>Cancel plan</Button> : <span />}
              {!p.is_host && <Menu trigger={<Button variant="ghost" size="icon" aria-label="More"><MoreHorizontal /></Button>} items={[{ label: "Report plan", icon: <Flag />, onSelect: () => setSheet("report") }]} />}</div>
          </div>
          <p className="px-2 text-sm text-dim">Meeting someone new? Pick a public place and <Link href="/guidelines" className="font-semibold underline">tell a friend where you are</Link>.</p>
        </aside>
      </div>

      <Sheet open={sheet === "join"} onOpenChange={toggle("join")} title="Ask to join" description={`${p.host.name} approves who comes.`}><div className="grid gap-4"><Field label="Add a note (optional)">{(x) => <textarea {...x} rows={3} maxLength={200} className="field resize-none" placeholder="Hi! I love this route." value={note} onChange={(e) => setNote(e.target.value)} />}</Field><Button size="lg" loading={join.isPending} onClick={() => join.mutate(undefined)}>Send request</Button></div></Sheet>
      <Sheet open={sheet === "cancel"} onOpenChange={toggle("cancel")} title="Cancel this plan?" description="Everyone going gets told. This cannot be undone."><div className="grid gap-4"><Field label="Reason (optional)">{(x) => <input {...x} maxLength={200} className="field" value={note} onChange={(e) => setNote(e.target.value)} />}</Field><Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate(undefined)}>Cancel the plan</Button></div></Sheet>
      <Confirm open={sheet === "leave"} onOpenChange={toggle("leave")} title="Are you sure?" body={going ? "You leave the group chat and your spot opens up for someone else." : "You can ask again later if there is space."} action={going ? "Leave" : "Yes, take me off"} loading={leave.isPending} onConfirm={() => leave.mutate(undefined)} />
      {sheet === "invite" && <Invite p={p} onClose={close} />}
      <ReportSheet type="plan" id={p.id} name="this plan" open={sheet === "report"} onOpenChange={toggle("report")} />
    </article>
  );
}
const Line = ({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) => <div className="flex items-start gap-4"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-hot-soft text-hot-text [&_svg]:size-5">{icon}</span><div className="min-w-0 self-center">{children}</div></div>;
function Invite({ p, onClose }: { p: PlanDetail; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ["invites", p.id], queryFn: () => api().inviteSuggestions(p.id) });
  const invite = useAction((u: string) => api().inviteToPlan(p.id, u), { refresh: [["plan"], ["invites"]], done: "Invited" });
  return (
    <Sheet open onOpenChange={(o) => !o && onClose()} title="Invite people" description="Your connections, and people nearby who are into this.">
      {!data ? <Skeleton className="h-40" /> : !data.length ? <p className="text-mute">Nobody to suggest right now. New people show up as they set a vibe near your plan.</p>
        : <ul className="grid gap-2">{data.map((u) => <li key={u.id} className="flex items-center gap-3"><Avatar person={u} online={u.online} /><span className="min-w-0 flex-1"><b className="block truncate font-semibold">{u.name}, {u.age}</b><span className="text-sm text-dim">{u.connected ? "Connected" : "Into this kind of thing"}</span></span><Button size="sm" variant="outline" disabled={invite.isPending} onClick={() => invite.mutate(u.id)} aria-label={`Invite ${u.name}`}>Invite</Button></li>)}</ul>}
      {!!p.invited?.length && <p className="mt-4 text-sm text-dim">Waiting for an answer: {p.invited.map((x) => x.name).join(", ")}</p>}
    </Sheet>
  );
}
