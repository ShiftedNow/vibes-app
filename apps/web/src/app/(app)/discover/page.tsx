"use client";
import { CONNECTION_TYPES, distanceLabel, plural, RADIUS_STEPS, timeAgo, WHENS, type DiscoverFilters, type FeedItem } from "@vibes/shared";
import { List, Map as MapIcon, SlidersHorizontal } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useState } from "react";
import { Avatar, DemoTag } from "@/components/avatar";
import { Star } from "@/components/brand";
import { PersonSpotlight, PersonTile, SparkButton, StoryRing, VibeBanner } from "@/components/people";
import { PlanCard } from "@/components/plan-card";
import { LocationPicker } from "@/components/profile-fields";
import { Button, Chips, Empty, SectionTitle, Sheet, Skeleton, Switch } from "@/components/ui";
import { CategoryLabel } from "@/components/vibe-icon";
import { useAction, useCatalog, useDiscover, useFeed, useMe, useMyVibes, usePlans, usePreferences } from "@/lib/queries";
import { api } from "@/lib/supabase/client";

const MapView = dynamic(() => import("@/components/map-view"), { ssr: false, loading: () => <Skeleton className="h-[min(62vh,34rem)]" /> });
const km = (n: number) => `${n} km`;

export default function Discover() {
  const me = useMe().data!, prefs = usePreferences().data, catalog = useCatalog().data;
  const [f, setF] = useState<DiscoverFilters>({ when: "any" }), [view, setView] = useState<"cards" | "map">("cards"), [open, setOpen] = useState(false);
  const found = useDiscover(f), tonight = usePlans({ when: "tonight" }).data, plans = usePlans({ when: f.when, category: f.category, radius_km: f.radius_km }).data;
  const vibes = useMyVibes().data, mine = vibes?.find((v) => v.is_live) ?? vibes?.[0];
  const people = found.data?.people ?? [], radius = f.radius_km ?? found.data?.radius_km ?? prefs?.radius_km ?? 3;
  const refresh = [["discover"]];
  const pass = useAction((id: string) => api().passPerson(id), { refresh }), reset = useAction(() => api().resetPasses(), { refresh });
  const setRadius = useAction((r: number) => api().updatePreferences(me.id, { radius_km: r }), { refresh: [["preferences"], ["plans"], ["feed"]] });
  const showLocation = useAction((v: boolean) => api().updatePreferences(me.id, { discoverable: v }), { refresh: [["preferences"], ["discover"]], done: "You are visible again" });
  const [skipped, setSkipped] = useState<string[]>([]);

  if (found.data?.needs_location) return <div className="mx-auto max-w-lg"><div className="panel grid gap-5 p-7"><h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">Where are you?</h1><p className="text-mute">Vibes shows people close enough to meet, so it needs a rough idea of where you are.</p><LocationPicker /></div></div>;

  const count = [f.category, f.connection, f.available_only, f.radius_km].filter(Boolean).length;
  const deck = people.filter((p) => !skipped.includes(p.id) && (p.relationship === "none" || p.relationship === "spark_received"));
  const same = people.filter((p) => p.same_vibe), top = deck[0];
  const next = (id: string) => setSkipped((s) => [...s, id]);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[clamp(1.875rem,3.6vw,2.5rem)]">Who’s up for it?</h1>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setOpen(true)}><SlidersHorizontal className="size-4" />Filters{count > 0 && ` (${count})`}</Button>
          <Button variant="dark" size="sm" onClick={() => setView(view === "map" ? "cards" : "map")}>{view === "map" ? <><List className="size-4" />Cards</> : <><MapIcon className="size-4" />Map</>}</Button>
        </div>
      </div>
      <Chips label="When" options={WHENS} value={f.when!} onChange={(when) => { setSkipped([]); setF({ ...f, when }); }} className="no-bar -mx-3.5 mt-5 flex-nowrap overflow-x-auto px-3.5 pb-1" />

      {prefs && !prefs.discoverable && <Notice>You are hidden, so nobody nearby can see your vibe. <button type="button" className="font-semibold underline" onClick={() => showLocation.mutate(true)}>Show me again</button></Notice>}
      {vibes && !mine && <Notice><Link href="/now" className="font-semibold underline">Set your vibe</Link> to see who feels the same, and to be found.</Notice>}

      {view === "map" ? <div className="mt-6">{me.location && <MapView center={me.location} radius={radius} people={people} plans={plans?.plans ?? []} />}</div> : found.isPending ? <Skeleton className="mt-6 h-[34rem]" /> : <>
        {people.length > 0 && <div className="no-bar -mx-3.5 mt-6 flex snap-x gap-2 overflow-x-auto px-3.5 pb-1">{people.slice(0, 20).map((p) => <StoryRing key={p.id} p={p} />)}</div>}
        <div className="mt-4 grid items-start gap-x-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div>
            <SectionTitle aside={deck.length ? `${plural(deck.length, "person", "people")} within ${km(radius)}` : undefined}>Vibe check</SectionTitle>
            {top ? <PersonSpotlight key={top.id} p={top} onPass={() => { next(top.id); pass.mutate(top.id); }} onSent={() => next(top.id)} />
              : <Empty icon={<Star />} title={skipped.length || people.length ? "That is everyone for now" : "Nobody nearby yet"} action={<>
                {(skipped.length > 0 || people.length === 0) && <Button variant="outline" onClick={() => { setSkipped([]); reset.mutate(undefined); }}>Show people again</Button>}
                {radius < 50 && <Button onClick={() => setF({ ...f, radius_km: RADIUS_STEPS.find((r) => r > radius) })}>Look within {km(RADIUS_STEPS.find((r) => r > radius) ?? 50)}</Button>}
                <Button asChild variant="outline"><Link href="/plans/new">Host a plan</Link></Button></>}>{count || f.when !== "any" ? "Try a wider radius or fewer filters." : "New vibes appear here as people set them. Host a plan to give people a reason to come out."}</Empty>}
          </div>
          <aside className="grid gap-5 max-lg:mt-10 lg:sticky lg:top-24">
            <section className="panel p-5"><h2 className="text-lg">Same vibe, near you</h2>
              <p className="mt-1 mb-4 text-sm text-dim">{mine ? `${plural(same.length, "person", "people")} feeling something like “${mine.title}”` : "Set a vibe to see your matches"}</p>
              {same.length > 0 && <div className="grid grid-cols-3 gap-2.5">{same.slice(0, 6).map((p) => <PersonTile key={p.id} p={p} />)}</div>}</section>
            <section className="panel p-5"><h2 className="text-lg">Tonight’s plans</h2><p className="mt-1 mb-4 text-sm text-dim">Small groups, real places</p>
              <div className="grid gap-3">{tonight?.plans.slice(0, 3).map((p) => <PlanCard key={p.id} plan={p}  />)}
                {tonight && !tonight.plans.length && <p className="text-mute">Nothing on yet. <Link href="/plans/new" className="font-semibold text-hot-text">Start something</Link></p>}
                <Link href="/plans" className="font-semibold text-hot-text">See all plans</Link></div></section>
          </aside>
        </div>
        <Around />
      </>}

      <Sheet open={open} onOpenChange={setOpen} title="Filters">
        <div className="grid gap-6">
          <Group title="How far"><Chips size="sm" label="How far" options={RADIUS_STEPS.map((r) => ({ value: String(r), label: km(r) }))} value={String(radius)} onChange={(r) => { setF({ ...f, radius_km: Number(r) }); setRadius.mutate(Number(r)); }} /></Group>
          <Group title="Kind of vibe"><Chips size="sm" label="Kind of vibe" options={(catalog?.categories ?? []).map((c) => ({ value: c.slug, label: <CategoryLabel slug={c.slug} name={c.name} /> }))} value={f.category ?? null} onChange={(c) => setF({ ...f, category: f.category === c ? null : c })} /></Group>
          <Group title="Open to"><Chips size="sm" label="Open to" options={CONNECTION_TYPES} value={f.connection ?? null} onChange={(c) => setF({ ...f, connection: f.connection === c ? null : c })} /></Group>
          <Switch label="Free right now" hint="Only people who can meet at the moment" checked={!!f.available_only} onChange={(v) => setF({ ...f, available_only: v })} />
          <div className="flex justify-between gap-2"><Button variant="ghost" onClick={() => setF({ when: f.when })}>Clear</Button><Button onClick={() => setOpen(false)}>Show {found.data?.more ? `${found.data.total}+ people` : plural(found.data?.total ?? 0, "person", "people")}</Button></div>
        </div>
      </Sheet>
    </>
  );
}
const Notice = ({ children }: { children: React.ReactNode }) => <p className="mt-5 rounded-xl border border-line bg-white px-5 py-3.5">{children}</p>;
const Group = ({ title, children }: { title: string; children: React.ReactNode }) => <div><h3 className="mb-3 text-xl">{title}</h3>{children}</div>;

/** Finite on purpose: a handful of ways to meet, then it ends. */
function Around() {
  const { data } = useFeed();
  if (!data?.length) return null;
  return <section className="mt-12"><SectionTitle aside="Fresh vibes and plans">Around you</SectionTitle><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.map((i) => <FeedCard key={i.kind + (i.kind === "vibe" ? i.vibe.id : i.plan.id)} item={i} />)}</div><p className="mt-8 text-center text-dim">That is all for now. Go outside.</p></section>;
}
function FeedCard({ item: i }: { item: FeedItem }) {
  if (i.kind !== "vibe") return <div className="grid content-start gap-2"><p className="px-1 text-sm font-semibold text-mute">{i.kind === "joined" ? `${plural(i.count, "person", "people")} joined today` : `${i.plan.host.name} is hosting`} · {timeAgo(i.at)}</p><PlanCard plan={i.plan} className="h-full" /></div>;
  return (
    <article className="panel flex flex-col gap-4 p-4">
      <Link href={`/people/${i.person.id}`} className="flex items-center gap-3"><Avatar person={i.person} online={i.person.online} /><span className="min-w-0"><b className="flex items-center gap-2 font-semibold">{i.person.name}, {i.person.age}<DemoTag show={i.person.is_demo} /></b><span className="text-sm text-dim">{[distanceLabel(i.distance_km), timeAgo(i.at)].filter(Boolean).join(" · ")}</span></span></Link>
      <VibeBanner vibe={i.vibe} className="flex-1" />
      <SparkButton person={i.person} vibe={i.vibe} relationship={i.relationship} size="sm" quiet className="self-start" />
    </article>
  );
}
