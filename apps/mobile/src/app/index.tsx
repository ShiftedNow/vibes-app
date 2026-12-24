import { useRouter } from "expo-router";
import { View } from "react-native";
import { Button, Card, Logo, Screen, T } from "@/components/ui";
import { VibeTile } from "@/components/vibe-icon";
import { colors } from "@/lib/look";

const EXAMPLES = [["food-drink", "Coffee and conversation", "Next hour"], ["night-out", "Live music, then dumplings", "Tonight"], ["ideas", "Talk through a startup idea", "Tomorrow"], ["adventure", "Long walk, no rush", "This weekend"]] as const;
export default function Welcome() {
  const router = useRouter();
  return (
    <Screen>
      <Logo />
      <T v="hero" style={{ marginTop: 22, fontSize: 46, lineHeight: 49, letterSpacing: -1.8 }}>What’s your vibe?</T>
      <T color={colors.mute} style={{ fontSize: 18, lineHeight: 26 }}>Meet people nearby who feel like doing the same thing. Tonight, tomorrow or this weekend.</T>
      <View style={{ gap: 9, marginVertical: 10 }} accessible={false}>{EXAMPLES.map(([c, t, w]) => <Card key={t} style={{ flexDirection: "row", alignItems: "center", padding: 13, gap: 13 }}><VibeTile category={c} /><View style={{ flex: 1 }}><T v="strong">{t}</T><T v="small" color={colors.mute}>{w}</T></View></Card>)}</View>
      <Button onPress={() => router.push("/sign-up")}>Create an account</Button>
      <Button variant="outline" onPress={() => router.push("/sign-in")}>I have an account</Button>
      <T v="small" style={{ textAlign: "center" }}>For people aged 18 and over.</T>
    </Screen>
  );
}
