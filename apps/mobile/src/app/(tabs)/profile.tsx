import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { ChevronRight } from "lucide-react-native";
import { Pressable, View } from "react-native";
import { interestName, Portrait, Verified, VibeBanner } from "@/components/people";
import { Button, Card, Row, Screen, T, Tag } from "@/components/ui";
import { colors, shadow } from "@/lib/look";
import { useCatalog, useMe, useMyVibes } from "@/lib/queries";
import { signOut } from "@/lib/push";
import { SITE } from "@/lib/supabase";

export default function Profile() {
  const router = useRouter(), q = useMe(), me = q.data, vibes = useMyVibes().data ?? [], catalog = useCatalog().data;
  if (!me) return null;
  const missing = [!me.photo_path && "a photo", !me.bio && "a few words about you", !me.prompts.length && "a prompt", !me.interests.length && "some interests"].filter(Boolean) as string[];
  const link = (label: string, go: () => void) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={label} onPress={go} style={{ flexDirection: "row", alignItems: "center", minHeight: 52 }}><T v="strong" style={{ flex: 1 }}>{label}</T><ChevronRight size={20} color={colors.dim} /></Pressable>;
  return (
    <Screen tab onRefresh={() => q.refetch()}>
      <View style={[{ height: 400, borderRadius: 32, borderWidth: 6, borderColor: "#fff", overflow: "hidden" }, shadow]}><Portrait person={{ id: me.id, name: me.display_name, photo_path: me.photo_path }} letter={190} /></View>
      <Row gap={10}><T v="hero">{me.display_name}</T><T v="h1" color={colors.mute}>{me.age}</T><Verified on={me.verification === "verified"} size={28} /></Row>
      <Button variant="outline" onPress={() => router.push("/edit-profile")}>Edit profile</Button>
      {missing.length > 0 && <View style={{ backgroundColor: colors.hotSoft, borderRadius: 22, padding: 16 }}><T v="strong" color={colors.hotText}>Help people say yes</T><T color={colors.hotText}>Add {missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0]}.</T></View>}
      {vibes.map((v) => <VibeBanner key={v.id} vibe={v} />)}
      {me.bio && <Card><T>{me.bio}</T></Card>}
      {me.prompts.map((p) => <Card key={p.question}><T v="label">{p.question}</T><T v="h2" italic>{p.answer}</T></Card>)}
      {me.interests.length > 0 && <Card><Row>{me.interests.map((i) => <Tag key={i}>{interestName(catalog, i)}</Tag>)}</Row></Card>}
      <Card style={{ gap: 0 }}>{link("See your profile as others do", () => router.push(`/people/${me.id}`))}{link("Sparks and connections", () => router.push("/sparks"))}{link("Settings, privacy and safety", () => router.push("/settings"))}{me.role !== "member" && !!SITE && link("Moderation (opens the website)", () => void WebBrowser.openBrowserAsync(`${SITE}/admin`))}</Card>
      <Button variant="ghost" onPress={() => void signOut()}>Sign out</Button>
    </Screen>
  );
}
