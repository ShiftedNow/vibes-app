import { distanceLabel, planTime, type Plan } from "@vibes/shared";
import { useRouter } from "expo-router";
import { Clock, MapPin } from "lucide-react-native";
import { Pressable, StyleSheet, View } from "react-native";
import { Faces } from "./people";
import { DemoTag, Row, T, Tag } from "./ui";
import { VibeTile } from "./vibe-icon";
import { colors, shadow } from "@/lib/look";

export function planBadge(p: Plan): string | null {
  if (p.status === "cancelled") return "Cancelled";
  if (p.status === "completed") return "Over";
  if (p.under_review) return "Being reviewed";
  if (p.is_host) return "Hosting";
  return p.my_status === "approved" ? "Going" : p.my_status === "requested" ? "Asked to join" : p.my_status === "invited" ? "You are invited" : null;
}
export function PlanCard({ plan: p }: { plan: Plan }) {
  const router = useRouter(), badge = planBadge(p), left = p.max_participants - p.going;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${p.title}, ${planTime(p.starts_at)}, ${p.area_label}`} onPress={() => router.push(`/plans/${p.id}`)} style={({ pressed }) => [s.card, shadow, { opacity: p.status === "scheduled" ? (pressed ? 0.85 : 1) : 0.65 }]}>
      <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" }}><VibeTile category={p.category} /><Row gap={6}>{badge && <Tag tone="dark">{badge}</Tag>}<DemoTag show={p.host.is_demo} /></Row></View>
      <View style={{ gap: 5 }}><T v="h3">{p.title}</T>
        <View style={s.line}><Clock size={16} color={colors.mute} /><T v="small" color={colors.mute}>{planTime(p.starts_at)}</T></View>
        <View style={s.line}><MapPin size={16} color={colors.mute} /><T v="small" color={colors.mute} numberOfLines={1} style={{ flex: 1 }}>{p.area_label}{p.distance_km != null && `, ${distanceLabel(p.distance_km)!.replace(/^\w/, (c) => c.toLowerCase())}`}</T></View></View>
      <View style={s.foot}><Faces people={[p.host, ...p.friends_going]} size={26} /><T v="label" style={{ flex: 1 }}>{p.going} of {p.max_participants} going</T>{p.status === "scheduled" && left <= 2 && <T v="label" color={colors.hotText}>{left > 0 ? `${left} ${left === 1 ? "spot" : "spots"} left` : "Full"}</T>}</View>
    </Pressable>
  );
}
const s = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: "#fff", padding: 17, gap: 13 }, line: { flexDirection: "row", alignItems: "center", gap: 7 },
  foot: { flexDirection: "row", alignItems: "center", gap: 9, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 13 },
});
