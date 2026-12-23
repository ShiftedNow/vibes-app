import { distanceLabel, planTime, type Plan } from "@vibes/shared";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, Text } from "react-native";
import { Faces } from "./people";
import { DemoTag, Row, T, Tag } from "./ui";
import { font, shadow } from "@/lib/look";

export function planBadge(p: Plan): string | null {
  if (p.status === "cancelled") return "Cancelled";
  if (p.status === "completed") return "Over";
  if (p.under_review) return "Being reviewed";
  if (p.is_host) return "Hosting";
  return p.my_status === "approved" ? "Going" : p.my_status === "requested" ? "Asked to join" : p.my_status === "invited" ? "You are invited" : null;
}
export const PlanBack = ({ plan: p, size = 120 }: { plan: Pick<Plan, "color1" | "color2" | "emoji">; size?: number }) => <>
  <LinearGradient colors={[p.color1, p.color2]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
  <LinearGradient colors={["rgba(18,7,11,.72)", "rgba(18,7,11,.42)", "rgba(18,7,11,.15)"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0.2 }} style={StyleSheet.absoluteFill} />
  <Text accessible={false} allowFontScaling={false} style={{ position: "absolute", right: -10, bottom: -14, fontSize: size, opacity: 0.25 }}>{p.emoji}</Text></>;

export function PlanCard({ plan: p }: { plan: Plan }) {
  const router = useRouter(), badge = planBadge(p), left = p.max_participants - p.going;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${p.title}, ${planTime(p.starts_at)}, ${p.area_label}`} onPress={() => router.push(`/plans/${p.id}`)} style={({ pressed }) => [s.card, shadow, { opacity: p.status === "scheduled" ? (pressed ? 0.9 : 1) : 0.65 }]}>
      <PlanBack plan={p} />
      <Row style={{ justifyContent: "space-between" }}><Tag tone="glass">{planTime(p.starts_at)}</Tag>{badge ? <Tag>{badge}</Tag> : <DemoTag show={p.host.is_demo} />}</Row>
      <T v="h2" color="#fff">{p.title}</T>
      <T v="small" color="#fff" numberOfLines={1}>{p.area_label}{p.distance_km != null && ` · ${distanceLabel(p.distance_km)!.replace(/^\w/, (c) => c.toLowerCase())}`}</T>
      <Row gap={10}><Faces people={[p.host, ...p.friends_going]} /><T v="label" color="#fff" style={{ fontFamily: font.bold }}>{p.going} of {p.max_participants} going{left <= 0 ? " · Full" : ""}</T></Row>
    </Pressable>
  );
}
const s = StyleSheet.create({ card: { minHeight: 190, borderRadius: 24, padding: 18, gap: 8, overflow: "hidden", justifyContent: "space-between" } });
