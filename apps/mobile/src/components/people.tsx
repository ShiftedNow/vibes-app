import { distanceLabel, icebreakersFor, matchLabel, REPORT_REASONS, sparkSchema, vibeTimeLabel, type Availability, type Catalog, type DiscoveredPerson, type PersonCard, type Relationship, type ReportReason, type ReportType, type Vibe } from "@vibes/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { BadgeCheck, UserRound, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Button, Chips, DemoTag, Field, IconButton, Row, Sheet, Star, T, Tag } from "./ui";
import { VibeTile } from "./vibe-icon";
import { colors, font, personTone, shadow, toneOf } from "@/lib/look";
import { PEOPLE_KEYS, useAction, useCatalog } from "@/lib/queries";
import { api } from "@/lib/supabase";

type P = Pick<PersonCard, "id" | "name" | "photo_path">;
export const AVAILABILITY: { value: Availability; label: string }[] = [{ value: "available", label: "Free to meet" }, { value: "maybe", label: "Maybe" }, { value: "busy", label: "Not free right now" }];
export const interestName = (c: Catalog | undefined, slug: string) => c?.interests.find((x) => x.slug === slug)?.name ?? slug;

/** Fills its parent with the person's photo, or their initial on a quiet colour. */
export function Portrait({ person, letter }: { person: P; letter: number }) {
  const url = api.photoUrl(person.photo_path);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: personTone(person.id), alignItems: "center", justifyContent: "center" }]}>
      <Text allowFontScaling={false} accessible={false} style={{ fontFamily: font.bold, fontSize: letter, color: letter > 40 ? "rgba(255,255,255,.4)" : "#fff" }}>{person.name.slice(0, 1).toUpperCase()}</Text>
      {url && <Image source={url} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />}
    </View>
  );
}
export function Avatar({ person, size = 48, online, style }: { person: P; size?: number; online?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: size, height: size }, style]}><View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}><Portrait person={person} letter={size * 0.42} /></View>
    {online && <View accessibilityLabel="Online now" style={s.dot} />}</View>;
}
export const Faces = ({ people, size = 30 }: { people: P[]; size?: number }) => <View style={{ flexDirection: "row" }}>{people.slice(0, 4).map((p, i) => <Avatar key={p.id} person={p} size={size} style={[s.face, { width: size + 4, height: size + 4, borderRadius: size }, i > 0 && { marginLeft: -10 }]} />)}</View>;
export const Verified = ({ on, size = 20 }: { on: boolean; size?: number }) => (on ? <BadgeCheck size={size} color={colors.verified} accessibilityLabel="Verified" /> : null);
/** A vibe on a light wash of its own colour. */
export function VibeBanner({ vibe }: { vibe: Vibe }) {
  return (
    <View style={[s.banner, { backgroundColor: `${toneOf(vibe.category)}14` }]}><VibeTile category={vibe.category} />
      <View style={{ flex: 1, gap: 1 }}><T v="h3">{vibe.title}</T><T v="small" color={colors.mute}>{vibeTimeLabel(vibe)} · {AVAILABILITY.find((a) => a.value === vibe.availability)!.label}</T>
        {vibe.description && <T style={{ marginTop: 5 }}>{vibe.description}</T>}</View></View>
  );
}

/** The one button that starts a connection. What it says depends on where the two of you are. */
export function SparkButton({ person, vibe, relationship, small, quiet, onSent }: { person: PersonCard; vibe?: Vibe | null; relationship: Relationship; small?: boolean; quiet?: boolean; onSent?: () => void }) {
  const [open, setOpen] = useState(false), router = useRouter();
  if (relationship === "self") return null;
  if (relationship === "connected") return <Button variant={quiet ? "outline" : "dark"} small={small} onPress={() => router.push("/sparks")}>Connected</Button>;
  if (relationship === "spark_sent") return <Button variant="outline" small={small} disabled>Spark sent</Button>;
  // Their spark can land while you are still writing yours. Keep the sheet: sending connects you both.
  if (relationship === "spark_received" && !open) return <Button small={small} onPress={() => router.push("/sparks")}>Answer their spark</Button>;
  return <><Button variant={quiet ? "outline" : "primary"} small={small} icon={(c) => <Star color={c} size={18} />} onPress={() => setOpen(true)}>Send a spark</Button><SparkSheet person={person} vibe={vibe} open={open} onClose={() => setOpen(false)} onSent={onSent} /></>;
}
export function SparkSheet({ person, vibe, open, onClose, onSent }: { person: PersonCard; vibe?: Vibe | null; open: boolean; onClose: () => void; onSent?: () => void }) {
  const router = useRouter(), [text, setText] = useState(""), [error, setError] = useState<string>();
  const send = useAction((m: string) => api.sendSpark(person.id, m, vibe?.id), {
    refresh: PEOPLE_KEYS, done: (r) => (r.status === "sent" ? `Spark sent to ${person.name}` : `It's mutual! You and ${person.name} are connected`),
    onDone: (r) => { onClose(); setText(""); onSent?.(); if (r.conversation_id) router.push(`/chats/${r.conversation_id}`); },
  });
  const submit = () => { const r = sparkSchema.safeParse(text); if (!r.success) return setError(r.error.issues[0]!.message); setError(undefined); send.mutate(r.data); };
  return (
    <Sheet open={open} onClose={onClose} title={`Spark ${person.name}`} description="If they say yes, a chat opens with your message in it.">
      <Field label="Say something (optional)" value={text} onChangeText={setText} maxLength={200} multiline placeholder="Something about their vibe..." error={error} />
      {icebreakersFor(vibe?.category).map((t) => <Pressable key={t} accessibilityRole="button" onPress={() => setText(t)} style={s.idea}><T>{t}</T></Pressable>)}
      <Button loading={send.isPending} onPress={submit} icon={(c) => <Star color={c} />}>Send spark</Button>
    </Sheet>
  );
}

/** One person at a time, photo first. */
export function PersonSpotlight({ p, onPass, onSent }: { p: DiscoveredPerson; onPass: () => void; onSent: () => void }) {
  const { data: catalog } = useCatalog(), [spark, setSpark] = useState(false), router = useRouter(), open = () => router.push(`/people/${p.id}`);
  return (
    <View style={[s.spot, shadow]} accessibilityLabel={p.name}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Open ${p.name}'s profile`} style={{ height: 340, justifyContent: "flex-end" }}>
        <Portrait person={p} letter={96} />
        <LinearGradient colors={["transparent", "rgba(0,0,0,.1)", "rgba(0,0,0,.75)"]} style={StyleSheet.absoluteFill} />
        <View style={{ padding: 18, gap: 8 }}>
          <Row gap={6}>{p.online && <Tag tone="glass">Online now</Tag>}{p.verified && <Tag tone="glass">Verified</Tag>}{p.same_vibe && <Tag tone="glass">Same vibe</Tag>}<Tag tone="glass">{matchLabel(p.score)}</Tag><DemoTag show={p.is_demo} /></Row>
          <T v="h1" color="#fff">{p.name} {p.age}</T>
          {p.distance_km != null && <T color="#fff">{distanceLabel(p.distance_km)}</T>}
        </View>
      </Pressable>
      <View style={s.actions}>
        <IconButton label={`Not now, ${p.name}`} size={52} onPress={onPass}><X size={21} color={colors.ink} /></IconButton>
        <Button style={{ flex: 1 }} icon={(c) => <Star size={19} color={c} />} accessibilityLabel={`Send ${p.name} a spark`} onPress={() => setSpark(true)}>Spark</Button>
        <IconButton label={`About ${p.name}`} size={52} onPress={open}><UserRound size={21} color={colors.ink} /></IconButton>
      </View>
      <View style={{ padding: 18, gap: 14 }}>
        <VibeBanner vibe={p.vibe} />
        {p.prompt && <View style={{ gap: 2 }}><T v="small">{p.prompt.question}</T><T v="strong">{p.prompt.answer}</T></View>}
        {p.shared_interests.length > 0 && <Row><T v="small">You both like</T>{p.shared_interests.slice(0, 5).map((i) => <Tag key={i}>{interestName(catalog, i)}</Tag>)}</Row>}
      </View>
      <SparkSheet person={p} vibe={p.vibe} open={spark} onClose={() => setSpark(false)} onSent={onSent} />
    </View>
  );
}
export function StoryRing({ p }: { p: DiscoveredPerson }) {
  const router = useRouter();
  return <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}, ${p.vibe.title}`} onPress={() => router.push(`/people/${p.id}`)} style={{ width: 76, alignItems: "center", gap: 5 }}>
    <View style={{ padding: 2.5, borderRadius: 40, borderWidth: 2, borderColor: toneOf(p.vibe.category) }}><Avatar person={p} size={58} /></View><T v="label" color={colors.ink} numberOfLines={1}>{p.name}</T></Pressable>;
}

export function ReportSheet({ type, id, name, open, onClose }: { type: ReportType; id: string; name: string; open: boolean; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason | null>(null), [details, setDetails] = useState("");
  const report = useAction(() => api.report(type, id, reason!, details), { done: "Thank you. Our team will look at this.", onDone: () => { onClose(); setReason(null); setDetails(""); } });
  return (
    <Sheet open={open} onClose={onClose} title={`Report ${name}`} description="They will not know who reported them. If you are in danger, call the emergency services first.">
      <Chips label="Reason" options={REPORT_REASONS} value={reason} onChange={setReason} />
      <Field label="Anything that helps us understand (optional)" value={details} onChangeText={setDetails} maxLength={1000} multiline />
      <Button disabled={!reason} loading={report.isPending} onPress={() => report.mutate(undefined)}>Send report</Button>
    </Sheet>
  );
}
const s = StyleSheet.create({
  dot: { position: "absolute", right: 0, bottom: 0, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: "#fff", backgroundColor: colors.live },
  face: { borderWidth: 2, borderColor: "#fff", backgroundColor: "#fff" },
  banner: { flexDirection: "row", gap: 13, borderRadius: 13, padding: 14 },
  idea: { borderWidth: 1, borderColor: colors.line, borderRadius: 12, paddingHorizontal: 15, paddingVertical: 11, alignSelf: "flex-start" },
  spot: { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", borderWidth: 1, borderColor: colors.line },
  actions: { flexDirection: "row", gap: 10, padding: 14, borderBottomWidth: 1, borderBottomColor: colors.line },
});
