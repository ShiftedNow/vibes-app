import { timeAgo, type Connection, type Spark } from "@vibes/shared";
import { useRouter } from "expo-router";
import { MessageCircle } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { Avatar, VibeBanner } from "@/components/people";
import { Button, Card, DemoTag, Empty, IconButton, Loading, Row, Screen, SectionTitle, T } from "@/components/ui";
import { colors } from "@/lib/look";
import { PEOPLE_KEYS, useAction, useSparks } from "@/lib/queries";
import { api } from "@/lib/supabase";

export default function Sparks() {
  const q = useSparks(), d = q.data;
  return (
    <Screen back title="Sparks" onRefresh={() => q.refetch()}>{!d ? <Loading /> : <>
      <SectionTitle em="you">Waiting for</SectionTitle>
      {d.received.length ? d.received.map((s) => <Received key={s.id} s={s} />) : <Empty title="No sparks right now">When somebody wants to connect with you, it shows up here.</Empty>}
      {d.sent.length > 0 && <><SectionTitle em="sent" aside="Not answered yet">You</SectionTitle>{d.sent.map((s) => <Sent key={s.id} s={s} />)}</>}
      {d.connections.length > 0 && <><SectionTitle em="connections">Your</SectionTitle>{d.connections.map((c) => <Friend key={c.id} c={c} />)}</>}</>}</Screen>
  );
}
function Who({ p, note }: { p: Spark["person"]; note?: string }) {
  const router = useRouter();
  return <Pressable accessibilityRole="button" accessibilityLabel={`${p.name}'s profile`} onPress={() => router.push(`/people/${p.id}`)} style={{ flex: 1, flexDirection: "row", gap: 12, alignItems: "center" }}><Avatar person={p} size={54} online={p.online} /><View style={{ flex: 1 }}><Row><T v="strong">{p.name}, {p.age}</T><DemoTag show={p.is_demo} /></Row>{note && <T v="small">{note}</T>}</View></Pressable>;
}
function Received({ s }: { s: Spark }) {
  const router = useRouter(), answer = useAction((yes: boolean) => api.respondSpark(s.id, yes), { refresh: [...PEOPLE_KEYS, ["conversations"], ["notifications"]], onDone: (r) => { if (r.conversation_id) router.push(`/chats/${r.conversation_id}`); } });
  return <Card><Who p={s.person} note={timeAgo(s.created_at)} />{s.message && <T v="h3" italic>{s.message}</T>}{s.vibe && <VibeBanner vibe={s.vibe} />}<Button loading={answer.isPending} onPress={() => answer.mutate(true)}>Accept and chat</Button><Button variant="ghost" disabled={answer.isPending} onPress={() => answer.mutate(false)}>Not for me</Button></Card>;
}
function Sent({ s }: { s: Spark }) { const take = useAction(() => api.withdrawSpark(s.id), { refresh: PEOPLE_KEYS, done: "Spark withdrawn" }); return <Card style={{ flexDirection: "row", alignItems: "center" }}><Who p={s.person} note={timeAgo(s.created_at)} /><Button small variant="outline" loading={take.isPending} onPress={() => take.mutate(undefined)}>Withdraw</Button></Card>; }
function Friend({ c }: { c: Connection }) { const router = useRouter(); return <Card style={{ flexDirection: "row", alignItems: "center" }}><Who p={c} />{c.conversation_id && <IconButton label={`Message ${c.name}`} onPress={() => router.push(`/chats/${c.conversation_id}`)}><MessageCircle size={20} color={colors.ink} /></IconButton>}</Card>; }
