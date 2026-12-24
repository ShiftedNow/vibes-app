import { distanceLabel, icebreakersFor, matchLabel, REPORT_REASONS, sparkSchema, vibeTimeLabel, type Availability, type Catalog, type DiscoveredPerson, type PersonCard, type Relationship, type ReportReason, type ReportType, type Vibe } from "@vibes/shared";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { BadgeCheck, X } from "lucide-react-native";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Button, Chips, DemoTag, Field, IconButton, Row, Sheet, Star, T, Tag } from "./ui";
import { colors, font, GRAD, pairFor, shadow } from "@/lib/look";
import { PEOPLE_KEYS, useAction, useCatalog } from "@/lib/queries";
import { api } from "@/lib/supabase";

type P = Pick<PersonCard, "id" | "name" | "photo_path">;
export const AVAILABILITY: { value: Availability; label: string }[] = [{ value: "available", label: "Free to meet" }, { value: "maybe", label: "Maybe" }, { value: "busy", label: "Not free right now" }];
export const interestName = (c: Catalog | undefined, slug: string) => { const i = c?.interests.find((x) => x.slug === slug); return i ? `${i.emoji} ${i.name}` : slug; };

/** Fills its parent with the person's photo, or their initial on a gradient. */
export function Portrait({ person, letter }: { person: P; letter: number }) {
  const url = api.photoUrl(person.photo_path);
  return (
    <LinearGradient colors={pairFor(person.id)} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={[StyleSheet.absoluteFill, { alignItems: "center", justifyContent: "center" }]}>
      <Text allowFontScaling={false} accessible={false} style={{ fontFamily: font.italic, fontSize: letter, color: "rgba(255,255,255,.85)" }}>{person.name.slice(0, 1).toUpperCase()}</Text>
      {url && <Image source={url} style={StyleSheet.absoluteFill} contentFit="cover" transition={200} />}
    </LinearGradient>
  );
}
export function Avatar({ person, size = 48, online, style }: { person: P; size?: number; online?: boolean; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ width: size, height: size }, style]}><View style={{ width: size, height: size, borderRadius: size / 2, overflow: "hidden" }}><Portrait person={person} letter={size * 0.42} /></View>
    {online && <View accessibilityLabel="Online now" style={s.dot} />}</View>;
}
export const Faces = ({ people, size = 30 }: { people: P[]; size?: number }) => <View style={{ flexDirection: "row" }}>{people.slice(0, 4).map((p, i) => <Avatar key={p.id} person={p} size={size} style={[s.face, { width: size + 4, height: size + 4, borderRadius: size }, i > 0 && { marginLeft: -10 }]} />)}</View>;
export const Verified = ({ on, size = 20 }: { on: boolean; size?: number }) => (on ? <BadgeCheck size={size} color={colors.verified} accessibilityLabel="Verified" /> : null);
export const DARKEN = ["rgba(20,8,12,.28)", "rgba(20,8,12,.28)"] as const;

export function VibeBanner({ vibe, children }: { vibe: Vibe; children?: React.ReactNode }) {
  return (
    <LinearGradient colors={[vibe.color1, vibe.color2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.banner}>
      <LinearGradient colors={DARKEN} style={StyleSheet.absoluteFill} />
      <Row><Tag tone="glass">{vibeTimeLabel(vibe)}</Tag><Tag tone="glass">{AVAILABILITY.find((a) => a.value === vibe.availability)!.label}</Tag></Row>
      <T v="h2" italic color="#fff"><Text style={{ fontFamily: undefined }}>{vibe.emoji}</Text> {vibe.title}</T>
      {vibe.description && <T color="#fff" style={{ fontFamily: font.medium }}>{vibe.description}</T>}
      {children}
    </LinearGradient>
  );
}

/** The one button that starts a connection. What it says depends on where the two of you are. */
export function SparkButton({ person, vibe, relationship, small, onSent }: { person: PersonCard; vibe?: Vibe | null; relationship: Relationship; small?: boolean; onSent?: () => void }) {
  const [open, setOpen] = useState(false), router = useRouter();
  if (relationship === "self") return null;
  if (relationship === "connected") return <Button variant="dark" small={small} onPress={() => router.push("/sparks")}>Connected</Button>;
  if (relationship === "spark_sent") return <Button variant="outline" small={small} disabled>Spark sent</Button>;
  // Their spark can land while you are still writing yours. Keep the sheet: sending connects you both.
  if (relationship === "spark_received" && !open) return <Button small={small} onPress={() => router.push("/sparks")}>Answer their spark</Button>;
  return <><Button small={small} icon={(c) => <Star color={c} size={18} />} onPress={() => setOpen(true)}>Send a spark</Button><SparkSheet person={person} vibe={vibe} open={open} onClose={() => setOpen(false)} onSent={onSent} /></>;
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
      {icebreakersFor(vibe?.category).map((t) => <Pressable key={t} accessibilityRole="button" onPress={() => setText(t)} style={s.idea}><T color={colors.hotText} style={{ fontFamily: font.medium }}>{t}</T></Pressable>)}
      <Button loading={send.isPending} onPress={submit} icon={(c) => <Star color={c} />}>Send spark</Button>
    </Sheet>
  );
}

/** One person at a time, photo first. */
export function PersonSpotlight({ p, onPass, onSent }: { p: DiscoveredPerson; onPass: () => void; onSent: () => void }) {
  const { data: catalog } = useCatalog(), [spark, setSpark] = useState(false), router = useRouter(), open = () => router.push(`/people/${p.id}`);
  return (
    <View style={[s.spot, shadow]} accessibilityLabel={p.name}>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel={`Open ${p.name}'s profile`} style={{ height: 380, justifyContent: "flex-end" }}>
        <Portrait person={p} letter={190} />
        <LinearGradient colors={["transparent", "rgba(20,8,12,.15)", "rgba(20,8,12,.85)"]} style={StyleSheet.absoluteFill} />
        <View style={{ padding: 20, paddingBottom: 46, gap: 8 }}>
          <Row gap={6}>{p.online && <Tag tone="glass">Online now</Tag>}{p.verified && <Tag tone="glass">Verified</Tag>}{p.same_vibe && <Tag tone="glass">Same vibe</Tag>}<Tag tone="glass">{matchLabel(p.score)}</Tag><DemoTag show={p.is_demo} /></Row>
          <T v="h1" color="#fff">{p.name} {p.age}</T>
          {p.distance_km != null && <T color="#fff">{distanceLabel(p.distance_km)}</T>}
        </View>
      </Pressable>
      <View style={s.actions}>
        <IconButton label={`Not now, ${p.name}`} size={58} onPress={onPass}><X color={colors.mute} /></IconButton>
        <Pressable accessibilityRole="button" accessibilityLabel={`Send ${p.name} a spark`} onPress={() => setSpark(true)} style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}><LinearGradient colors={GRAD} style={s.big}><Star size={32} color="#fff" /></LinearGradient></Pressable>
        <IconButton label={`About ${p.name}`} size={58} onPress={open}><T v="h2" italic>i</T></IconButton>
      </View>
      <View style={{ padding: 18, gap: 14 }}>
        <VibeBanner vibe={p.vibe} />
        {p.prompt && <View style={s.prompt}><T v="label">{p.prompt.question}</T><T v="h3" italic>{p.prompt.answer}</T></View>}
        {p.shared_interests.length > 0 && <Row><T v="small">You both like</T>{p.shared_interests.slice(0, 5).map((i) => <Tag key={i}>{interestName(catalog, i)}</Tag>)}</Row>}
      </View>
      <SparkSheet person={p} vibe={p.vibe} open={spark} onClose={() => setSpark(false)} onSent={onSent} />
    </View>
  );
}
export function StoryRing({ p }: { p: DiscoveredPerson }) {
  const router = useRouter();
  return <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}, ${p.vibe.title}`} onPress={() => router.push(`/people/${p.id}`)} style={{ width: 76, alignItems: "center", gap: 5 }}>
    <LinearGradient colors={[p.vibe.color1, p.vibe.color2]} style={{ padding: 3, borderRadius: 40 }}><View style={{ padding: 2.5, borderRadius: 40, backgroundColor: "#fff" }}><Avatar person={p} size={58} /></View></LinearGradient><T v="label" color={colors.ink} numberOfLines={1}>{p.name}</T></Pressable>;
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
  banner: { borderRadius: 22, padding: 18, gap: 9, overflow: "hidden" },
  idea: { backgroundColor: colors.hotSoft, borderRadius: 16, paddingHorizontal: 15, paddingVertical: 11, alignSelf: "flex-start" },
  spot: { backgroundColor: "#fff", borderRadius: 30, overflow: "hidden", borderWidth: 1, borderColor: colors.line },
  actions: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 18, marginTop: -36 },
  big: { width: 74, height: 74, borderRadius: 37, alignItems: "center", justifyContent: "center" },
  prompt: { backgroundColor: "#faf4f1", borderRadius: 20, padding: 16, gap: 4, borderWidth: 1, borderColor: colors.line },
});
