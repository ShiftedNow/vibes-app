import { Tabs } from "expo-router/js-tabs";
import { CalendarDays, Compass, MessageCircle, Sun, User } from "lucide-react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors, font } from "@/lib/look";
import { useUnread } from "@/lib/queries";

export const unstable_settings = { initialRouteName: "discover" };
export default function TabsLayout() {
  const { data: unread } = useUnread(), { bottom } = useSafeAreaInsets(), badge = (n?: number) => (n ? (n > 9 ? "9+" : n) : undefined);
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.hotText, tabBarInactiveTintColor: colors.mute, tabBarLabelStyle: { fontFamily: font.medium, fontSize: 11, lineHeight: 15 }, tabBarBadgeStyle: { backgroundColor: colors.hotText, color: "#fff", fontSize: 11 }, tabBarStyle: { height: 62 + bottom, paddingTop: 4, backgroundColor: "#fff", borderTopColor: colors.line }, sceneStyle: { backgroundColor: colors.bg } }}>
      <Tabs.Screen name="discover" options={{ title: "Discover", tabBarIcon: ({ color }) => <Compass color={color} size={23} /> }} />
      <Tabs.Screen name="now" options={{ title: "Vibe now", tabBarIcon: ({ color }) => <Sun color={color} size={23} /> }} />
      <Tabs.Screen name="plans" options={{ title: "Plans", tabBarIcon: ({ color }) => <CalendarDays color={color} size={23} /> }} />
      <Tabs.Screen name="chats" options={{ title: "Chats", tabBarBadge: badge(unread?.messages), tabBarIcon: ({ color }) => <MessageCircle color={color} size={23} /> }} />
      <Tabs.Screen name="profile" options={{ title: "Profile", tabBarIcon: ({ color }) => <User color={color} size={23} /> }} />
    </Tabs>
  );
}
