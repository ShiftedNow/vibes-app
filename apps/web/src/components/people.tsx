"use client";
import { distanceLabel, icebreakersFor, matchLabel, REPORT_REASONS, sparkSchema, toneOf, vibeTimeLabel, type Availability, type Catalog, type DiscoveredPerson, type PersonCard, type Relationship, type ReportReason, type ReportType, type Vibe } from "@vibes/shared";
import { BadgeCheck, MapPin, UserRound, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { Avatar, DemoTag, Portrait, Tag } from "./avatar";
import { Star } from "./brand";
import { VibeIcon, VibeTile } from "./vibe-icon";
import { Button, Chips, Field, Sheet } from "./ui";
import { PEOPLE_KEYS, useAction, useCatalog } from "@/lib/queries";
import { api } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export const Verified = ({ on }: { on: boolean }) => (on ? <span title="Checked by the Vibes team" className="inline-flex text-verified"><BadgeCheck className="size-[1.1em]" aria-label="Verified" /></span> : null);
export const AVAILABILITY: { value: Availability; label: string }[] = [{ value: "available", label: "Free to meet" }, { value: "maybe", label: "Maybe" }, { value: "busy", label: "Not free right now" }];

export function VibeTag({ vibe, className }: { vibe: Vibe; className?: string }) {
  return <Tag className={className}><VibeIcon category={vibe.category} className="size-4" /><span className="truncate">{vibe.title}</span><span className="font-normal whitespace-nowrap text-dim">{vibeTimeLabel(vibe)}</span></Tag>;
}
export const interestName = (c: Catalog | undefined, slug: string) => c?.interests.find((x) => x.slug === slug)?.name ?? slug;

/** The one button that starts a connection. What it says depends on where the two of you are. */
export function SparkButton({ person, vibe, relationship, size = "md", quiet, className, onSent }: { person: PersonCard; vibe?: Vibe | null; relationship: Relationship; size?: "sm" | "md" | "lg"; quiet?: boolean; className?: string; onSent?: () => void }) {
  const [open, setOpen] = useState(false);
  if (relationship === "self") return null;
  if (relationship === "connected") return <Button asChild variant={quiet ? "outline" : "dark"} size={size} className={className}><Link href="/sparks">Connected</Link></Button>;
  if (relationship === "spark_sent") return <Button variant="outline" size={size} disabled className={className}>Spark sent</Button>;
  // Their spark can land while you are still writing yours. Keep the sheet: sending connects you both.
  if (relationship === "spark_received" && !open) return <Button asChild size={size} className={className}><Link href="/sparks">Answer their spark</Link></Button>;
  return <><Button variant={quiet ? "outline" : "primary"} size={size} className={className} onClick={() => setOpen(true)}><Star className="size-4.5" />Send a spark</Button><SparkSheet person={person} vibe={vibe} open={open} onOpenChange={setOpen} onSent={onSent} /></>;
}

export function SparkSheet({ person, vibe, open, onOpenChange, onSent }: { person: PersonCard; vibe?: Vibe | null; open: boolean; onOpenChange: (o: boolean) => void; onSent?: () => void }) {
  const router = useRouter(), [text, setText] = useState(""), [error, setError] = useState<string>();
  const send = useAction((m: string) => api().sendSpark(person.id, m, vibe?.id), {
    refresh: PEOPLE_KEYS, done: (r) => (r.status === "sent" ? `Spark sent to ${person.name}` : `It's mutual! You and ${person.name} are connected`),
    onDone: (r) => { onOpenChange(false); setText(""); onSent?.(); if (r.conversation_id) router.push(`/chats/${r.conversation_id}`); },
  });
  const submit = () => { const r = sparkSchema.safeParse(text); if (!r.success) return setError(r.error.issues[0]!.message); setError(undefined); send.mutate(r.data); };
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Spark ${person.name}`} description="If they say yes, a chat opens with your message in it.">
      <div className="grid gap-4">
        {vibe && <div className="flex items-center gap-3"><Avatar person={person} size={48} /><VibeTag vibe={vibe} /></div>}
        <Field label="Say something (optional)" error={error}>{(p) => <textarea {...p} rows={3} maxLength={200} className="field resize-none" placeholder="Something about their vibe..." value={text} onChange={(e) => setText(e.target.value)} />}</Field>
        <div className="grid justify-items-start gap-2" aria-label="Ideas">{icebreakersFor(vibe?.category).map((t) => <button key={t} type="button" onClick={() => setText(t)} className="rounded-xl border border-line px-4 py-2.5 text-left text-[15px] transition hover:bg-sunken">{t}</button>)}</div>
        <Button size="lg" onClick={submit} loading={send.isPending}><Star />Send spark</Button>
      </div>
    </Sheet>
  );
}

/** One person at a time, photo first. */
export function PersonSpotlight({ p, onPass, onSent }: { p: DiscoveredPerson; onPass: () => void; onSent: () => void }) {
  const { data: catalog } = useCatalog(), [spark, setSpark] = useState(false);
  return (
    <article className="animate-pop overflow-hidden rounded-hero border border-line bg-card shadow-soft" aria-label={p.name}>
      <div className="relative flex h-[clamp(20rem,48vh,28rem)] items-end">
        <Portrait person={p} letter="text-8xl opacity-35" />
        <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/10 via-55% to-transparent" />
        <div className="relative grid w-full gap-2.5 p-6 text-white">
          <div className="flex flex-wrap gap-1.5">
            {p.online && <Tag className="bg-black/35 text-white backdrop-blur-md"><i className="size-2 rounded-full bg-[#5dffa8]" />Online now</Tag>}
            {p.verified && <Tag className="bg-white text-verified"><BadgeCheck className="size-4" />Verified</Tag>}
            {p.same_vibe && <Tag className="bg-black/35 text-white backdrop-blur-md"><Star className="size-3.5" />Same vibe</Tag>}
            <Tag className="bg-black/35 text-white backdrop-blur-md">{matchLabel(p.score)}</Tag><DemoTag show={p.is_demo} />
          </div>
          <h3 className="text-4xl"><Link href={`/people/${p.id}`} className="outline-offset-4">{p.name} <span className="font-normal">{p.age}</span></Link></h3>
          {p.distance_km != null && <p className="flex items-center gap-1.5 text-[15px]"><MapPin className="size-4" aria-hidden />{distanceLabel(p.distance_km)}</p>}
        </div>
      </div>
      <div className="flex gap-2.5 border-b border-line p-4">
        <Button variant="outline" size="lg" className="w-13 px-0" aria-label={`Not now, ${p.name}`} title="Hide for today" onClick={onPass}><X className="size-5" /></Button>
        <Button size="lg" className="flex-1" aria-label={`Send ${p.name} a spark`} disabled={p.relationship === "spark_sent" || p.relationship === "connected"} onClick={() => setSpark(true)}><Star />Spark</Button>
        <Button asChild variant="outline" size="lg" className="w-13 px-0"><Link href={`/people/${p.id}`} aria-label={`Open ${p.name}'s profile`}><UserRound className="size-5" /></Link></Button>
      </div>
      <div className="grid gap-4 p-6">
        <VibeBanner vibe={p.vibe} />
        {p.prompt && <div className="px-1"><p className="text-sm text-dim">{p.prompt.question}</p><p className="mt-0.5 text-lg font-medium">{p.prompt.answer}</p></div>}
        {p.shared_interests.length > 0 && <div className="flex flex-wrap items-center gap-2"><span className="text-sm text-dim">You both like</span>{p.shared_interests.slice(0, 5).map((i) => <Tag key={i}>{interestName(catalog, i)}</Tag>)}</div>}
      </div>
      <SparkSheet person={p} vibe={p.vibe} open={spark} onOpenChange={setSpark} onSent={onSent} />
    </article>
  );
}
export function VibeBanner({ vibe, className, children }: { vibe: Vibe; className?: string; children?: ReactNode }) {
  return (
    <div className={cn("flex items-start gap-3.5 rounded-xl p-4", className)} style={{ background: `color-mix(in srgb, ${toneOf(vibe.category)} 8%, white)` }}>
      <VibeTile category={vibe.category} />
      <div className="min-w-0 flex-1"><p className="text-lg leading-snug font-semibold tracking-tight">{vibe.title}</p>
        <p className="text-sm text-mute">{vibeTimeLabel(vibe)} · {AVAILABILITY.find((a) => a.value === vibe.availability)?.label}</p>
        {vibe.description && <p className="mt-2 text-[15px]">{vibe.description}</p>}</div>
      {children}
    </div>
  );
}
export function PersonTile({ p }: { p: DiscoveredPerson }) {
  return (
    <Link href={`/people/${p.id}`} className="group relative block aspect-3/4 overflow-hidden rounded-xl">
      <Portrait person={p} letter="text-3xl opacity-50" /><span className="absolute inset-0 bg-linear-to-t from-black/75 to-transparent to-60%" />
      {p.online && <i className="absolute top-2.5 left-2.5 size-3 rounded-full border-2 border-white bg-live" title="Online now" />}
      <span className="absolute inset-x-2.5 bottom-2 leading-tight text-white"><b className="block truncate text-sm font-bold">{p.name}, {p.age}</b><small className="block truncate text-xs">{p.vibe.title}</small></span>
    </Link>
  );
}
export function StoryRing({ p }: { p: DiscoveredPerson }) {
  return (
    <Link href={`/people/${p.id}`} className="grid w-20 shrink-0 snap-start justify-items-center gap-1.5 text-center text-[13px] font-medium">
      <span className="rounded-full border-2 p-0.5" style={{ borderColor: toneOf(p.vibe.category) }}><Avatar person={p} size={60} /></span><span className="w-full truncate">{p.name}</span>
    </Link>
  );
}

export function ReportSheet({ type, id, name, open, onOpenChange, onBlock }: { type: ReportType; id: string; name: string; open: boolean; onOpenChange: (o: boolean) => void; onBlock?: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null), [details, setDetails] = useState("");
  const report = useAction(() => api().report(type, id, reason!, details), { done: "Thank you. Our team will look at this.", onDone: () => { onOpenChange(false); setReason(null); setDetails(""); } });
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={`Report ${name}`} description="They will not know who reported them. If you are in danger, call the emergency services first.">
      <div className="grid gap-4">
        <Chips label="Reason" options={REPORT_REASONS} value={reason} onChange={setReason} />
        <Field label="Anything that helps us understand (optional)">{(p) => <textarea {...p} rows={3} maxLength={1000} className="field resize-none" value={details} onChange={(e) => setDetails(e.target.value)} />}</Field>
        <div className="flex flex-wrap justify-end gap-2">{onBlock && <Button variant="danger" onClick={onBlock}>Block too</Button>}<Button disabled={!reason} loading={report.isPending} onClick={() => report.mutate(undefined)}>Send report</Button></div>
      </div>
    </Sheet>
  );
}
