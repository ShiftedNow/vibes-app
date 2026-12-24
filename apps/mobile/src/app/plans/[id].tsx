import { useQuery } from "@tanstack/react-query";
import { clockTime, distanceLabel, errorMessage, planTime, plural, type PlanDetail } from "@vibes/shared";
import { useLocalSearchParams, useRouter } from "expo-router";
import { CalendarDays, EyeOff, Flag, Heart, MapPin, MessageCircle, X, type LucideIcon } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Avatar, Faces, ReportSheet } from "@/components/people";
import { planBadge } from "@/components/plan-card";
import { Button, Card, Confirm, DemoTag, Empty, Field, IconButton, Loading, Row, Screen, Sheet, T, Tag } from "@/components/ui";
import { VibeTile } from "@/components/vibe-icon";
import { colors } from "@/lib/look";
import { PLAN_KEYS, useAction, usePlan } from "@/lib/queries";
import { api } from "@/lib/supabase";

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>(), q = usePlan(id);
  if (q.isPending) return <Screen back><Loading /></Screen>;
  if (q.isError) return <Screen back><Empty icon={EyeOff} title="This plan is not available">{errorMessage(q.error)}</Empty></Screen>;
  return <Detail p={q.data} refetch={() => q.refetch()} />;
}
function Detail({ p, refetch }: { p: PlanDetail; refetch: () => Promise<unknown> }) {
  const router = useRouter(), refresh = PLAN_KEYS, [sheet, setSheet] = useState<"join" | "leave" | "cancel" | "report" | "invite" | null>(null), [note, setNote] = useState(""), close = () => setSheet(null);
  const join = useAction(() => api.joinPlan(p.id, note), { refresh, onDone: close, done: (r) => (r.my_status === "approved" ? "You're in! The meeting point and group chat are open" : `${p.host.name} will get your request`) });
  const leave = useAction(() => api.leavePlan(p.id), { refresh, onDone: close, done: "You left the plan" });
  const cancel = useAction(() => api.cancelPlan(p.id, note), { refresh, onDone: close, done: "Plan cancelled. Everyone has been told." });
  const like = useAction(() => api.togglePlanInterest(p.id), { refresh }), drop = useAction((u: string) => api.removeFromPlan(p.id, u), { refresh, done: "Removed from the plan" });
  const answer = useAction((a: { user: string; yes: boolean }) => api.respondToRequest(p.id, a.user, a.yes), { refresh });
  const live = p.status === "scheduled", going = p.my_status === "approved", full = p.going >= p.max_participants, badge = planBadge(p), short = Date.parse(p.ends_at) - Date.parse(p.starts_at) < 20 * 3600_000;
  const open = (id: string) => router.push(`/people/${id}`);
  return (
    <Screen back title="Plan" onRefresh={refetch} right={!p.is_host && <IconButton label="Report plan" onPress={() => setSheet("report")}><Flag size={19} color={colors.mute} /></IconButton>}>
      <VibeTile category={p.category} size={56} />
      <Row><T v="label">{p.category_name}</T>{badge && <Tag tone="dark">{badge}</Tag>}<DemoTag show={p.host.is_demo} /></Row>
      <T v="hero" style={{ marginTop: -8 }}>{p.title}</T>
      <Pressable accessibilityRole="button" onPress={() => open(p.host.id)} style={{ flexDirection: "row", gap: 10, alignItems: "center" }}><Avatar person={p.host} size={38} online={p.host.online} /><T v="strong">{p.is_host ? "Hosted by you" : `Hosted by ${p.host.name}, ${p.host.age}`}</T></Pressable>
      {p.status === "cancelled" && <Card style={{ backgroundColor: colors.hotSoft }}><T v="strong" color={colors.danger}>This plan was cancelled{p.cancel_reason ? `: ${p.cancel_reason}` : ""}</T></Card>}
      {p.my_status === "requested" && live && <Card style={{ backgroundColor: "#fff3cd" }}><T color="#6b4e00">You asked to join. We will tell you as soon as {p.host.name} answers.</T></Card>}
      <Card style={{ gap: 16 }}><Line icon={CalendarDays} title={planTime(p.starts_at)} note={`until ${short ? clockTime(p.ends_at) : planTime(p.ends_at)}`} /><Line icon={MapPin} title={p.area_label} note={distanceLabel(p.distance_km)} />
        {p.private ? <View style={{ backgroundColor: "#e9f7f0", borderRadius: 13, padding: 15, gap: 4 }}><T v="label" color="#0b5533">Only people who are going see this</T><T v="strong" color="#0b5533">{p.private.meeting_point ?? "No meeting point yet. Agree on one in the chat."}</T>{p.private.meeting_notes && <T color="#0b5533">{p.private.meeting_notes}</T>}</View> : <T v="small">You see the exact meeting point once you are in.</T>}
        {p.description && <T>{p.description}</T>}</Card>
      {!!p.requests?.length && live && <Card><T v="h2">Want to join</T>{p.requests.map((r) => <View key={r.id} style={{ gap: 9 }}><Pressable accessibilityRole="button" accessibilityLabel={`${r.name}'s profile`} onPress={() => open(r.id)} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Avatar person={r} /><View style={{ flex: 1 }}><T v="strong">{r.name}, {r.age}</T>{r.note && <T color={colors.mute}>{r.note}</T>}</View></Pressable><Row><Button small disabled={full} accessibilityLabel={`Approve ${r.name}`} loading={answer.isPending} onPress={() => answer.mutate({ user: r.id, yes: true })}>Approve</Button><Button small variant="ghost" accessibilityLabel={`Decline ${r.name}`} onPress={() => answer.mutate({ user: r.id, yes: false })}>Decline</Button></Row></View>)}{full && <T v="small">The plan is full. Make the group bigger to let more people in.</T>}</Card>}
      <Card><T v="strong">{p.going} of {p.max_participants} going</T><T v="small">{full ? "Full" : `${plural(p.max_participants - p.going, "spot")} left`}{p.interested > 0 ? ` · ${p.interested} interested` : ""}</T>
        {p.participants?.map((x) => <View key={x.id} style={{ flexDirection: "row", alignItems: "center" }}><Pressable accessibilityRole="button" accessibilityLabel={`${x.name}'s profile`} onPress={() => open(x.id)} style={{ flex: 1, flexDirection: "row", gap: 11, alignItems: "center", minHeight: 48 }}><Avatar person={x} size={40} online={x.online} /><T v="strong">{x.name}</T>{x.role === "host" && <T v="small">Host</T>}</Pressable>{p.is_host && x.role !== "host" && live && <IconButton label={`Remove ${x.name}`} solid={false} onPress={() => drop.mutate(x.id)}><X size={18} color={colors.dim} /></IconButton>}</View>)}
        {!p.participants && p.friends_going.length > 0 && <Row><Faces people={p.friends_going} /><T v="label">{p.friends_going.map((x) => x.name).join(", ")} going</T></Row>}
        {p.conversation_id && <Button variant={p.is_host ? "primary" : "dark"} icon={(c) => <MessageCircle size={20} color={c} />} onPress={() => router.push(`/chats/${p.conversation_id}`)}>Group chat</Button>}
        {live && p.is_host && <><Button variant="outline" onPress={() => setSheet("invite")}>Invite people</Button><Button variant="outline" onPress={() => router.push(`/plans/edit/${p.id}`)}>Edit</Button><Button variant="ghost" onPress={() => { setNote(""); setSheet("cancel"); }}>Cancel plan</Button></>}
        {live && !p.is_host && !going && p.my_status !== "requested" && <Button disabled={full || p.my_status === "declined" || p.my_status === "removed"} loading={join.isPending} onPress={() => (p.my_status === "invited" || !p.approval_required ? join.mutate(undefined) : setSheet("join"))}>{full ? "Full" : p.my_status === "invited" ? "Accept invite" : p.approval_required ? "Ask to join" : "Join"}</Button>}
        {live && !p.is_host && !p.my_status && <Button variant="outline" loading={like.isPending} icon={(c) => <Heart size={18} color={p.i_am_interested ? colors.hot : c} fill={p.i_am_interested ? colors.hot : "none"} />} onPress={() => like.mutate(undefined)}>{p.i_am_interested ? "Interested" : "I'm interested"}</Button>}
        {live && !p.is_host && (going || p.my_status === "requested" || p.my_status === "invited") && <Button variant="ghost" onPress={() => setSheet("leave")}>{going ? "Leave plan" : p.my_status === "invited" ? "Decline invite" : "Take back request"}</Button>}</Card>
      <T v="small">Meeting someone new? Pick a public place and tell a friend where you are.</T>
      <Sheet open={sheet === "join"} onClose={close} title="Ask to join" description={`${p.host.name} approves who comes.`}><Field label="Add a note (optional)" value={note} onChangeText={setNote} maxLength={200} multiline placeholder="Hi! I love this route." /><Button loading={join.isPending} onPress={() => join.mutate(undefined)}>Send request</Button></Sheet>
      <Sheet open={sheet === "cancel"} onClose={close} title="Cancel this plan?" description="Everyone going gets told. This cannot be undone."><Field label="Reason (optional)" value={note} onChangeText={setNote} maxLength={200} /><Button variant="danger" loading={cancel.isPending} onPress={() => cancel.mutate(undefined)}>Cancel the plan</Button></Sheet>
      <Confirm open={sheet === "leave"} onClose={close} title="Are you sure?" body={going ? "You leave the group chat and your spot opens up for someone else." : "You can ask again later if there is space."} action={going ? "Leave" : "Yes, take me off"} loading={leave.isPending} onConfirm={() => leave.mutate(undefined)} />
      <Invite p={p} open={sheet === "invite"} onClose={close} /><ReportSheet type="plan" id={p.id} name="this plan" open={sheet === "report"} onClose={close} />
    </Screen>
  );
}
const Line = ({ icon: Icon, title, note }: { icon: LucideIcon; title: string; note?: string | null }) => <View style={{ flexDirection: "row", gap: 13, alignItems: "center" }}><View style={{ width: 40, height: 40, borderRadius: 11, backgroundColor: colors.sunken, alignItems: "center", justifyContent: "center" }}><Icon size={20} color={colors.ink} /></View><View style={{ flex: 1 }}><T v="strong">{title}</T>{note && <T v="small" color={colors.mute}>{note}</T>}</View></View>;
function Invite({ p, open, onClose }: { p: PlanDetail; open: boolean; onClose: () => void }) {
  const { data } = useQuery({ queryKey: ["invites", p.id], queryFn: () => api.inviteSuggestions(p.id), enabled: open }), invite = useAction((u: string) => api.inviteToPlan(p.id, u), { refresh: [["plan"], ["invites"]], done: "Invited" });
  return <Sheet open={open} onClose={onClose} title="Invite people" description="Your connections, and people nearby who are into this.">{!data ? <Loading /> : !data.length ? <T color={colors.mute}>Nobody to suggest right now.</T> : data.map((u) => <View key={u.id} style={{ flexDirection: "row", gap: 12, alignItems: "center" }}><Avatar person={u} online={u.online} /><View style={{ flex: 1 }}><T v="strong">{u.name}, {u.age}</T><T v="small">{u.connected ? "Connected" : "Into this kind of thing"}</T></View><Button small variant="outline" accessibilityLabel={`Invite ${u.name}`} disabled={invite.isPending} onPress={() => invite.mutate(u.id)}>Invite</Button></View>)}</Sheet>;
}
