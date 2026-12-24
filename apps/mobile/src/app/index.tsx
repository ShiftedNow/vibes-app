import { useRouter } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { StyleSheet, View } from "react-native";
import { Button, Logo, Screen, T, Tag } from "@/components/ui";

const CARDS = [["☕", "Coffee & conversation", "Next hour", "#d98b4f", "#5e2d1c"], ["🪩", "Let's go out", "Tonight", "#ff7a3d", "#9b2257"], ["💡", "Startup & business ideas", "Tomorrow", "#4d7dff", "#176b5c"], ["🧭", "Want to explore", "This weekend", "#ffae3d", "#94301f"]] as const;
export default function Welcome() {
  const router = useRouter();
  return (
    <Screen>
      <Logo />
      <T v="hero" style={{ marginTop: 14 }}>What&apos;s your <T v="hero" italic color="#ff5a6d">vibe?</T></T>
      <T style={{ fontSize: 18, lineHeight: 26 }}>Vibes connects you with people nearby who feel like doing the same thing. For tonight, tomorrow or this weekend.</T>
      <View style={s.grid} accessible={false}>{CARDS.map(([e, t, w, a, b]) => <LinearGradient key={t} colors={[a, b]} style={s.card}><Tag tone="glass">{w}</Tag><View><T style={{ fontSize: 28, lineHeight: 36 }}>{e}</T><T v="h3" italic color="#fff">{t}</T></View></LinearGradient>)}</View>
      <Button onPress={() => router.push("/sign-up")}>Create an account</Button>
      <Button variant="outline" onPress={() => router.push("/sign-in")}>I have an account</Button>
      <T v="small" style={{ textAlign: "center" }}>For people aged 18 and over.</T>
    </Screen>
  );
}
const s = StyleSheet.create({ grid: { flexDirection: "row", flexWrap: "wrap", gap: 12, marginVertical: 8 }, card: { flexGrow: 1, flexBasis: "45%", minHeight: 160, borderRadius: 24, borderWidth: 4, borderColor: "#fff", padding: 13, justifyContent: "space-between" } });
