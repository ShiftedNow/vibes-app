import { notificationPath, timeAgo } from "@vibes/shared";
import { useRouter } from "expo-router";
import { Pressable, View } from "react-native";
import { Button, Card, Empty, Loading, Screen, T } from "@/components/ui";
import { colors } from "@/lib/look";
import { useAction, useNotifications } from "@/lib/queries";
import { api } from "@/lib/supabase";

export default function Notifications() {
  const router = useRouter(), q = useNotifications(), read = useAction((ids?: string[]) => api.markNotificationsRead(ids), { refresh: [["notifications"], ["unread"]] });
  return (
    <Screen back title="What's new" onRefresh={() => q.refetch()} right={q.data?.some((n) => !n.read_at) && <Button small variant="ghost" onPress={() => read.mutate(undefined)}>Mark all read</Button>}>
      {!q.data ? <Loading /> : !q.data.length ? <Empty emoji="🔔" title="All quiet">Matches near you, sparks and plan updates land here.</Empty> : q.data.map((n) => (
        <Pressable key={n.id} accessibilityRole="button" accessibilityLabel={`${n.read_at ? "" : "New. "}${n.title}. ${n.body ?? ""}`} onPress={() => { if (!n.read_at) read.mutate([n.id]); const to = notificationPath(n); if (to !== "/notifications") router.push(to); }}>
          <Card style={{ flexDirection: "row", backgroundColor: n.read_at ? "#fff" : "#fff4f6" }}><View style={{ flex: 1, gap: 2 }}><T v="strong">{n.title}</T>{n.body && <T color={colors.mute}>{n.body}</T>}<T v="small">{timeAgo(n.created_at)}</T></View>{!n.read_at && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.hot, marginTop: 7 }} />}</Card></Pressable>))}
    </Screen>
  );
}
