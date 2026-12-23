import { planTime, timeAgo, type Conversation } from "@vibes/shared";
import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, View } from "react-native";
import { Avatar } from "@/components/people";
import { Button, Card, Empty, Loading, Screen, T, Tag } from "@/components/ui";
import { colors, font } from "@/lib/look";
import { useConversations, useMe } from "@/lib/queries";

export default function Chats() {
  const q = useConversations(), router = useRouter();
  return <Screen tab onRefresh={() => q.refetch()}><T v="hero">Chats</T>{!q.data ? <Loading /> : q.data.length ? q.data.map((c) => <Line key={c.id} c={c} />) : <Empty emoji="💬" title="Nothing yet" action={<Button onPress={() => router.navigate("/discover")}>Meet people</Button>}>A chat opens when someone accepts a spark, or when you join a plan.</Empty>}</Screen>;
}
function Line({ c }: { c: Conversation }) {
  const router = useRouter(), me = useMe().data, m = c.last_message, name = c.person?.name ?? c.plan!.title;
  const text = !m ? "Say hi" : m.sender_id === me?.id ? `You: ${m.body}` : c.kind === "plan" && m.sender_name ? `${m.sender_name}: ${m.body}` : m.body;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${name}${c.unread ? `, ${c.unread} new` : ""}. ${text}`} onPress={() => router.push(`/chats/${c.id}`)}>
      <Card style={{ flexDirection: "row", alignItems: "center", padding: 13 }}>
        {c.person ? <Avatar person={c.person} size={54} online={c.person.online} /> : <LinearGradient colors={[c.plan!.color1, c.plan!.color2]} style={{ width: 54, height: 54, borderRadius: 18, alignItems: "center", justifyContent: "center" }}><T style={{ fontSize: 25, lineHeight: 32 }}>{c.plan!.emoji}</T></LinearGradient>}
        <View style={{ flex: 1 }}><View style={{ flexDirection: "row", gap: 8, alignItems: "baseline" }}><T v="strong" numberOfLines={1} style={{ flex: 1 }}>{name}</T><T v="small">{timeAgo(m?.created_at ?? c.last_message_at)}</T></View>
          {c.plan && <T v="small" color={colors.hotText} numberOfLines={1}>{c.plan.status === "cancelled" ? "Cancelled" : planTime(c.plan.starts_at)}</T>}
          <T v="small" numberOfLines={1} color={c.unread ? colors.ink : colors.mute} style={c.unread ? { fontFamily: font.bold } : undefined}>{text}</T></View>
        {c.unread > 0 && <Tag tone="hot">{String(c.unread)}</Tag>}
      </Card>
    </Pressable>
  );
}
