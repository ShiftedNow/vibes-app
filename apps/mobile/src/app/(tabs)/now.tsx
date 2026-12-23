import { CONNECTION_TYPES, energyLabel, errorMessage, fieldErrors, plural, SLOTS, vibeSchema, vibeTimeLabel, vibeWindow, windowPreview, type Availability, type ConnectionType, type MyVibe, type Preset, type Slot } from "@vibes/shared";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { AVAILABILITY, VibeBanner } from "@/components/people";
import { Button, Card, Chips, Field, Problem, Row, Screen, SectionTitle, Sheet, T, toggleIn } from "@/components/ui";
import { WhenField } from "@/components/when-field";
import { colors } from "@/lib/look";
import { enablePush } from "@/lib/push";
import { useAction, useCatalog, useMe, useMyVibes, VIBE_KEYS } from "@/lib/queries";
import { api } from "@/lib/supabase";

const ENERGY = [10, 40, 65, 90].map((n) => ({ value: String(n), label: energyLabel(n) }));
const nearest = (e: number) => ENERGY.reduce((a, b) => (Math.abs(Number(b.value) - e) < Math.abs(Number(a.value) - e) ? b : a)).value;
export default function VibeNow() {
  const router = useRouter(), me = useMe().data, catalog = useCatalog().data, mine = useMyVibes(), vibes = mine.data;
  const [preset, setPreset] = useState<Preset | null>(null), [custom, setCustom] = useState(false), [title, setTitle] = useState(""), [category, setCategory] = useState("social"), [description, setDescription] = useState("");
  const [slot, setSlot] = useState<Slot>("tonight"), [from, setFrom] = useState(() => new Date()), [to, setTo] = useState(() => new Date(Date.now() + 3 * 3600_000));
  const [energy, setEnergy] = useState(40), [types, setTypes] = useState<ConnectionType[]>(me?.connection_types ?? ["friends"]), [visibility, setVisibility] = useState<"nearby" | "connections">("nearby"), [availability, setAvailability] = useState<Availability>("available");
  const [more, setMore] = useState(false), [all, setAll] = useState(false), [errors, setErrors] = useState<Record<string, string>>({});
  const chosen = custom ? null : preset ?? catalog?.presets.find((p) => p.is_featured) ?? null, cat = catalog?.categories.find((c) => c.slug === (chosen?.category ?? category));
  const w = slot === "custom" ? { start: from, end: to } : vibeWindow(slot), replaces = vibes?.find((v) => v.slot === slot);
  const publish = useAction((v: Parameters<typeof api.publishVibe>[0]) => api.publishVibe(v), {
    refresh: VIBE_KEYS, done: (v) => `Your vibe is out there. ${v.title}, ${vibeTimeLabel(v)}`,
    // The first vibe is when "tell me who feels the same" makes sense, so that is when we ask about notifications.
    onDone: () => { setDescription(""); if (Platform.OS !== "web") void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); void enablePush(true); },
  });
  function submit() {
    const r = vibeSchema.safeParse({ title: custom ? title : chosen?.name ?? "", category: cat?.slug ?? "", preset_id: chosen?.id ?? null, emoji: chosen?.emoji ?? cat?.emoji, description, energy, visibility, connection_types: types, availability, slot, starts_at: from.toISOString(), ends_at: to.toISOString() });
    if (!r.success) return setErrors(fieldErrors(r.error));
    setErrors({}); publish.mutate(r.data, { onError: (e) => setErrors({ form: errorMessage(e) }) });
  }
  function edit(v: MyVibe) {
    const p = catalog?.presets.find((x) => x.id === v.preset_id && x.name === v.title) ?? null;
    setPreset(p); setCustom(!p); setTitle(p ? "" : v.title); setCategory(v.category); setDescription(v.description ?? ""); setSlot(v.slot); setFrom(new Date(v.starts_at)); setTo(new Date(v.ends_at)); setEnergy(Number(nearest(v.energy))); setTypes(v.connection_types); setVisibility(v.visibility); setAvailability(v.availability); setMore(true);
  }
  const pick = (p: Preset | null) => { setPreset(p); setCustom(!p); setAll(false); if (Platform.OS !== "web") void Haptics.selectionAsync(); };
  const chip = (key: string, name: string, emoji: string, c: readonly [string, string], on: boolean, press: () => void) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={name} accessibilityState={{ selected: on }} aria-pressed={on} onPress={press} style={[s.preset, on && { backgroundColor: colors.ink, borderColor: colors.ink }]}><LinearGradient colors={c} style={s.dot}><T>{emoji}</T></LinearGradient><T v="strong" color={on ? "#fff" : colors.ink}>{name}</T></Pressable>;
  const presets = (list: Preset[]) => [chip("own", "My own words", "✍️", ["#ff4f79", "#ff8a5b"], custom, () => pick(null)), ...list.map((p) => chip(p.id, p.name, p.emoji ?? catalog!.categories.find((c) => c.slug === p.category)?.emoji ?? "✨", [p.color1, p.color2], chosen?.id === p.id, () => pick(p)))];
  return (
    <Screen tab onRefresh={() => mine.refetch()}>
      <T v="hero">What&apos;s your <T v="hero" italic color={cat?.color1 ?? colors.hot}>vibe?</T></T>
      <T color={colors.mute}>Pick a mood and when you are up for it. People nearby who feel the same will find you.</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -18, flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>{presets((catalog?.presets ?? []).filter((p) => p.is_featured || p.id === preset?.id))}</ScrollView>
      <Button small variant="ghost" style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} onPress={() => setAll(true)}>See every vibe</Button>
      <Card>
        {custom && <><Field label="Your vibe" value={title} onChangeText={setTitle} maxLength={60} placeholder="Poetry at midnight" error={errors.title} /><T v="label">Closest to</T><Chips scroll label="Closest to" options={(catalog?.categories ?? []).map((c) => ({ value: c.slug, label: c.name, emoji: c.emoji }))} value={category} onChange={setCategory} /></>}
        <Field label="Say a little more (optional)" value={description} onChangeText={setDescription} maxLength={200} placeholder="A cosy place and good questions" error={errors.description} />
        <T v="label">When</T><Chips label="When" options={SLOTS} value={slot} onChange={setSlot} />
        {slot === "custom" && <><WhenField label="From" value={from} min={new Date()} onChange={setFrom} /><WhenField label="Until" value={to} min={new Date()} onChange={setTo} error={errors.ends_at} /></>}
        <T v="small">{windowPreview(w.start, w.end)}{replaces ? `. Replaces “${replaces.title}”` : ""}</T>
        <Button small variant="ghost" style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} onPress={() => setMore(!more)}>{more ? "Fewer options" : "More options"}</Button>
        {more && <><T v="label">Energy</T><Chips label="Energy" options={ENERGY} value={nearest(energy)} onChange={(e) => setEnergy(Number(e))} />
          <T v="label">Open to</T><Chips label="Open to" options={CONNECTION_TYPES} value={types} onChange={(v) => setTypes(toggleIn(types, v))} />{errors.connection_types && <T v="small" color={colors.danger}>{errors.connection_types}</T>}
          <T v="label">Are you free to meet?</T><Chips label="Are you free to meet?" options={AVAILABILITY} value={availability} onChange={setAvailability} />
          <T v="label">Who can see it</T><Chips label="Who can see it" options={[{ value: "nearby", label: "People nearby" }, { value: "connections", label: "Only my connections" }]} value={visibility} onChange={setVisibility} /></>}
        <Problem text={errors.form} />
        {me && !me.location && <Button variant="outline" onPress={() => router.push("/location")}>Add your location so people find you</Button>}
        <Button loading={publish.isPending} disabled={!catalog} onPress={submit}>{replaces ? "Update my vibe" : "Set my vibe"}</Button>
      </Card>
      {!!vibes?.length && <><SectionTitle em="vibes" aside="They disappear by themselves">Your</SectionTitle>{vibes.map((v) => <Mine key={v.id} v={v} onEdit={() => edit(v)} />)}</>}
      <Sheet open={all} onClose={() => setAll(false)} title="Every vibe"><Row>{all && presets(catalog?.presets ?? [])}</Row></Sheet>
    </Screen>
  );
}
function Mine({ v, onEdit }: { v: MyVibe; onEdit: () => void }) {
  const router = useRouter(), end = useAction(() => api.cancelVibe(v.id), { refresh: VIBE_KEYS, done: "Vibe ended" }), set = useAction((a: Availability) => api.updateVibe(v.id, { availability: a }), { refresh: VIBE_KEYS });
  return <Card><VibeBanner vibe={v} /><Chips scroll label="Are you free?" options={AVAILABILITY} value={v.availability} onChange={(a) => set.mutate(a)} />
    <Row><Button small variant="outline" onPress={() => router.navigate("/discover")}>{v.match_count ? `${plural(v.match_count, "person", "people")} feel the same` : "See who is around"}</Button><Button small variant="ghost" accessibilityLabel={`Edit ${v.title}`} onPress={onEdit}>Edit</Button><Button small variant="ghost" accessibilityLabel={`End ${v.title}`} loading={end.isPending} onPress={() => end.mutate(undefined)}>End</Button></Row></Card>;
}
const s = StyleSheet.create({ preset: { flexDirection: "row", alignItems: "center", gap: 9, minHeight: 48, paddingLeft: 7, paddingRight: 16, borderRadius: 24, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff" }, dot: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" } });
