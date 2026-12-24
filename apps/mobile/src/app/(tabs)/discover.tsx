import { CONNECTION_TYPES, distanceLabel, plural, RADIUS_STEPS, timeAgo, WHENS, type DiscoverFilters, type FeedItem } from "@vibes/shared";
import { useRouter } from "expo-router";
import { Bell, List, Map as MapIcon, SlidersHorizontal } from "lucide-react-native";
import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import NearbyMap from "@/components/map";
import { Avatar, PersonSpotlight, SparkButton, StoryRing, VibeBanner } from "@/components/people";
import { LocationPicker } from "@/components/pickers";
import { PlanCard } from "@/components/plan-card";
import { Button, Card, Chips, DemoTag, Empty, IconButton, Loading, Logo, Row, Screen, SectionTitle, Sheet, Star, T, Toggle } from "@/components/ui";
import { colors } from "@/lib/look";
import { useAction, useCatalog, useDiscover, useFeed, useMe, useMyVibes, usePlans, usePreferences, useUnread } from "@/lib/queries";
import { api } from "@/lib/supabase";

const Count = ({ n }: { n?: number }) => (n ? <View style={{ position: "absolute", top: -3, right: -3, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, backgroundColor: colors.hotText, alignItems: "center", justifyContent: "center" }}><T color="#fff" maxFontSizeMultiplier={1} style={{ fontSize: 11, lineHeight: 14 }}>{n > 9 ? "9+" : n}</T></View> : null);

export default function Discover() {
  const router = useRouter(), me = useMe().data, prefs = usePreferences().data, catalog = useCatalog().data, unread = useUnread().data;
  const [f, setF] = useState<DiscoverFilters>({ when: "any" }), [map, setMap] = useState(false), [open, setOpen] = useState(false), [skipped, setSkipped] = useState<string[]>([]);
  const found = useDiscover(f), plans = usePlans({ when: f.when, category: f.category, radius_km: f.radius_km }).data, feed = useFeed(), vibes = useMyVibes().data;
  const refresh = [["discover"]];
  const pass = useAction((id: string) => api.passPerson(id), { refresh }), reset = useAction(() => api.resetPasses(), { refresh });
  const setRadius = useAction((r: number) => api.updatePreferences(me!.id, { radius_km: r }), { refresh: [["preferences"], ["plans"], ["feed"]] });
  const people = found.data?.people ?? [], radius = f.radius_km ?? found.data?.radius_km ?? prefs?.radius_km ?? 3, wider = RADIUS_STEPS.find((r) => r > radius);
  const deck = people.filter((p) => !skipped.includes(p.id) && (p.relationship === "none" || p.relationship === "spark_received")), top = deck[0];
  const next = (id: string) => setSkipped((s) => [...s, id]), count = [f.category, f.connection, f.available_only].filter(Boolean).length;
  const bar = (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}><Logo />
      <View style={{ flexDirection: "row", gap: 10 }}><View><IconButton label={`Sparks, ${unread?.sparks ?? 0} waiting`} onPress={() => router.push("/sparks")}><Star /></IconButton><Count n={unread?.sparks} /></View><View><IconButton label={`Notifications, ${unread?.notifications ?? 0} new`} onPress={() => router.push("/notifications")}><Bell size={20} color={colors.ink} /></IconButton><Count n={unread?.notifications} /></View></View></View>
  );
  if (found.data?.needs_location) return <Screen tab>{bar}<Card><T v="h1">Where are you?</T><T color={colors.mute}>Vibes shows people close enough to meet, so it needs a rough idea of where you are.</T><LocationPicker /></Card></Screen>;
  return (
    <Screen tab onRefresh={() => Promise.all([found.refetch(), feed.refetch()])}>
      {bar}
      <T v="hero">Who&apos;s up for <T v="hero" italic color="#ff5a6d">it?</T></T>
      <Chips scroll label="When" options={WHENS} value={f.when!} onChange={(when) => { setSkipped([]); setF({ ...f, when }); }} />
      <Row><Button small variant="outline" icon={(c) => <SlidersHorizontal size={16} color={c} />} onPress={() => setOpen(true)}>{count ? `Filters (${count})` : "Filters"}</Button><Button small variant="dark" icon={(c) => (map ? <List size={16} color={c} /> : <MapIcon size={16} color={c} />)} onPress={() => setMap(!map)}>{map ? "Cards" : "Map"}</Button></Row>
      {vibes && !vibes.length && <Card><T v="h3">Set your vibe first</T><T color={colors.mute}>Then you see who feels the same, and they can find you.</T><Button small onPress={() => router.navigate("/now")}>Set my vibe</Button></Card>}
      {prefs && !prefs.discoverable && <Card><T>You are hidden, so nobody nearby can see your vibe.</T><Button small variant="outline" onPress={() => router.push("/settings")}>Change this</Button></Card>}
      {found.isPending ? <Loading /> : map ? me?.location && <NearbyMap center={me.location} radius={radius} people={people} plans={plans?.plans ?? []} onOpen={(p) => router.push(p)} /> : <>
        {people.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: 6, paddingHorizontal: 14 }}>{people.slice(0, 20).map((p) => <StoryRing key={p.id} p={p} />)}</ScrollView>}
        <SectionTitle em="check" aside={deck.length ? `${plural(deck.length, "person", "people")} within ${radius} km` : undefined}>Vibe</SectionTitle>
        {top ? <PersonSpotlight key={top.id} p={top} onPass={() => { next(top.id); pass.mutate(top.id); }} onSent={() => next(top.id)} />
          : <Empty title={people.length || skipped.length ? "That is everyone for now" : "Nobody nearby yet"} action={<>{(skipped.length > 0 || !people.length) && <Button variant="outline" onPress={() => { setSkipped([]); reset.mutate(undefined); }}>Show people again</Button>}{wider && <Button onPress={() => setF({ ...f, radius_km: wider })}>{`Look within ${wider} km`}</Button>}<Button variant="outline" onPress={() => router.push("/plans/new")}>Host a plan</Button></>}>New vibes appear here as people set them.</Empty>}
        {!!feed.data?.length && <><SectionTitle em="you" aside="Fresh vibes and plans">Around</SectionTitle>{feed.data.map((i) => <FeedCard key={i.kind + (i.kind === "vibe" ? i.vibe.id : i.plan.id)} i={i} />)}<T v="small" style={{ textAlign: "center", marginTop: 8 }}>That is all for now. Go outside.</T></>}
      </>}
      <Sheet open={open} onClose={() => setOpen(false)} title="Filters">
        <T v="h3">How far</T><Chips label="How far" options={RADIUS_STEPS.map((r) => ({ value: String(r), label: `${r} km` }))} value={String(Number(radius))} onChange={(r) => { setF({ ...f, radius_km: Number(r) }); setRadius.mutate(Number(r)); }} />
        <T v="h3">Kind of vibe</T><Chips label="Kind of vibe" options={(catalog?.categories ?? []).map((c) => ({ value: c.slug, label: c.name, emoji: c.emoji }))} value={f.category ?? null} onChange={(c) => setF({ ...f, category: f.category === c ? null : c })} />
        <T v="h3">Open to</T><Chips label="Open to" options={CONNECTION_TYPES} value={f.connection ?? null} onChange={(c) => setF({ ...f, connection: f.connection === c ? null : c })} />
        <Toggle label="Free right now" hint="Only people who can meet at the moment" value={!!f.available_only} onChange={(v) => setF({ ...f, available_only: v })} />
        <Button onPress={() => setOpen(false)}>{`Show ${found.data?.more ? `${found.data.total}+ people` : plural(found.data?.total ?? 0, "person", "people")}`}</Button><Button variant="ghost" onPress={() => setF({ when: f.when })}>Clear</Button>
      </Sheet>
    </Screen>
  );
}
function FeedCard({ i }: { i: FeedItem }) {
  const router = useRouter();
  if (i.kind !== "vibe") return <View style={{ gap: 7 }}><T v="label">{i.kind === "joined" ? `${plural(i.count, "person", "people")} joined today` : `${i.plan.host.name} is hosting`} · {timeAgo(i.at)}</T><PlanCard plan={i.plan} /></View>;
  return <Card><Pressable accessibilityRole="button" accessibilityLabel={`${i.person.name}'s profile`} onPress={() => router.push(`/people/${i.person.id}`)} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Avatar person={i.person} online={i.person.online} /><View style={{ flex: 1 }}><Row><T v="strong">{i.person.name}, {i.person.age}</T><DemoTag show={i.person.is_demo} /></Row><T v="small">{[distanceLabel(i.distance_km), timeAgo(i.at)].filter(Boolean).join(" · ")}</T></View></Pressable><VibeBanner vibe={i.vibe} /><SparkButton small person={i.person} vibe={i.vibe} relationship={i.relationship} /></Card>;
}
