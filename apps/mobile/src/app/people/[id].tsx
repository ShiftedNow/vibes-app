import { CONNECTION_TYPES, distanceLabel, errorMessage, GROUP_PREFERENCES, plural, SOCIAL_STYLES } from "@vibes/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { MessageCircle, MoreHorizontal } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { interestName, Portrait, ReportSheet, SparkButton, Verified, VibeBanner } from "@/components/people";
import { ActionSheet, Button, Card, Confirm, DemoTag, Empty, IconButton, Loading, Row, Screen, T, Tag } from "@/components/ui";
import { colors, shadow } from "@/lib/look";
import { PEOPLE_KEYS, useAction, useCatalog, usePerson } from "@/lib/queries";
import { api } from "@/lib/supabase";

export default function PersonScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), router = useRouter(), q = usePerson(id), catalog = useCatalog().data, [sheet, setSheet] = useState<"menu" | "report" | "block" | "remove" | null>(null);
  const refresh = [...PEOPLE_KEYS, ["conversations"], ["plans"], ["my-plans"]], close = () => setSheet(null);
  const block = useAction(() => api.block(id), { refresh, done: "Blocked. You will not see each other again.", onDone: () => { close(); router.dismissTo("/discover"); } });
  const remove = useAction(() => api.removeConnection(id), { refresh, done: "Connection removed", onDone: close });
  if (q.isPending) return <Screen back><Loading /></Screen>;
  if (q.isError) return <Screen back><Empty emoji="🫥" title="This profile is not available">{errorMessage(q.error)}</Empty></Screen>;
  const p = q.data, part = (title: string, tags: ReactNode[]) => tags.length > 0 && <View style={{ gap: 7 }}><T v="label">{title}</T><Row>{tags}</Row></View>;
  return (
    <Screen back title={p.name} onRefresh={() => q.refetch()} right={p.relationship !== "self" && <IconButton label="More" onPress={() => setSheet("menu")}><MoreHorizontal color={colors.ink} /></IconButton>}>
      <View style={[{ height: 420, borderRadius: 32, borderWidth: 6, borderColor: "#fff", overflow: "hidden" }, shadow]}><Portrait person={p} letter={190} /></View>
      <Row gap={10}><T v="hero">{p.name}</T><T v="h1" color={colors.mute}>{p.age}</T><Verified on={p.verified} size={28} /></Row>
      <Row>{p.online && <Tag tone="live">Online now</Tag>}<DemoTag show={p.is_demo} />{p.pronouns && <T color={colors.mute}>{p.pronouns}</T>}<T color={colors.mute}>{distanceLabel(p.distance_km) ?? p.city ?? ""}</T></Row>
      {p.relationship === "self" ? <Button variant="outline" onPress={() => router.push("/edit-profile")}>Edit your profile</Button> : p.conversation_id ? <Button icon={(c) => <MessageCircle size={20} color={c} />} onPress={() => router.push(`/chats/${p.conversation_id}`)}>Message</Button> : <SparkButton person={p} vibe={p.vibes[0]} relationship={p.relationship} />}
      {p.mutual_connections > 0 && <T v="strong" color={colors.hotText}>You have {plural(p.mutual_connections, "connection")} in common</T>}
      {p.vibes.map((v) => <VibeBanner key={v.id} vibe={v} />)}
      {p.bio && <Card><T style={{ fontSize: 18, lineHeight: 26 }}>{p.bio}</T></Card>}
      {p.prompts.map((x) => <Card key={x.question}><T v="label">{x.question}</T><T v="h2" italic>{x.answer}</T></Card>)}
      <Card style={{ gap: 18 }}>
        {part("Into", p.interests.map((i) => <Tag key={i} tone={p.shared_interests.includes(i) ? "hot" : "plain"}>{interestName(catalog, i)}</Tag>))}{p.shared_interests.length > 0 && <T v="small">Pink means you both like it</T>}
        {part("Favourite activities", p.favourite_activities.map((a) => <Tag key={a}>{a}</Tag>))}{part("Favourite vibes", p.favourite_vibes.map((a) => <Tag key={a}>{a}</Tag>))}
        {part("Here for", p.connection_types.map((t) => <Tag key={t}>{CONNECTION_TYPES.find((x) => x.value === t)!.label}</Tag>))}
        {part("Social style", [SOCIAL_STYLES.find((x) => x.value === p.social_style)?.label, GROUP_PREFERENCES.find((x) => x.value === p.group_preference)?.label].filter((t) => !!t).map((t) => <Tag key={t}>{t!}</Tag>))}
      </Card>
      <ActionSheet open={sheet === "menu"} onClose={close} title={p.name} items={[p.relationship === "connected" && { label: "Remove connection", onPress: () => setSheet("remove") }, { label: "Report", onPress: () => setSheet("report") }, { label: "Block", danger: true, onPress: () => setSheet("block") }]} />
      <ReportSheet type="user" id={p.id} name={p.name} open={sheet === "report"} onClose={close} />
      <Confirm open={sheet === "block"} onClose={close} title={`Block ${p.name}?`} body="You will not see each other anywhere on Vibes, and your chat closes. We do not tell them." action={`Block ${p.name}`} loading={block.isPending} onConfirm={() => block.mutate(undefined)} />
      <Confirm open={sheet === "remove"} onClose={close} title="Remove this connection?" body={`Your chat with ${p.name} closes. You can connect again later.`} action="Remove" loading={remove.isPending} onConfirm={() => remove.mutate(undefined)} />
    </Screen>
  );
}
