import { useQuery, useQueryClient } from "@tanstack/react-query";
import { errorMessage, RADIUS_STEPS, timeAgo, type Preferences } from "@vibes/shared";
import { useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import { Linking, Share, View } from "react-native";
import { Button, Card, Chips, Field, Loading, Row, Screen, Sheet, T, Toggle } from "@/components/ui";
import { colors } from "@/lib/look";
import { enablePush, signOut } from "@/lib/push";
import { useAction, useMe, usePreferences } from "@/lib/queries";
import { api, SITE } from "@/lib/supabase";
import { toast } from "@/lib/toast";

type Flag = { [K in keyof Preferences]: Preferences[K] extends boolean ? K : never }[keyof Preferences];
export default function Settings() {
  const me = useMe().data!, { data: p } = usePreferences(), qc = useQueryClient(), router = useRouter(), blocks = useQuery({ queryKey: ["blocks"], queryFn: () => api.blocks() }).data ?? [];
  const [leaving, setLeaving] = useState(false), [word, setWord] = useState(""), [busy, setBusy] = useState(false);
  const save = useAction((x: Partial<Preferences>) => api.updatePreferences(me.id, x), { refresh: [["preferences"], ["discover"], ["plans"]] });
  const set = (x: Partial<Preferences>) => { qc.setQueryData(["preferences"], { ...p, ...x }); save.mutate(x, { onError: () => void qc.invalidateQueries({ queryKey: ["preferences"] }) }); };
  const unblock = useAction((id: string) => api.unblock(id), { refresh: [["blocks"], ["discover"], ["plans"], ["feed"]], done: "Unblocked" });
  const forget = useAction(() => api.clearLocation(), { refresh: [["me"], ["discover"], ["plans"], ["feed"]], done: "Location removed. Nobody nearby can find you now." });
  const flag = (k: Flag, label: string, hint?: string) => <Toggle label={label} hint={hint} value={!!p?.[k]} onChange={(v) => set({ [k]: v })} />;
  async function push(on: boolean) {
    set({ push_enabled: on }); if (!on) return;
    const state = await enablePush(true);
    if (state === "denied") { toast("Notifications are off for Vibes in your phone's settings."); void Linking.openSettings(); } else if (state === "unavailable") toast("Push does not work in this build or on a simulator.");
  }
  async function erase() { setBusy(true); try { await api.deleteAccount(me.id); await signOut(); } catch (e) { toast(errorMessage(e)); setBusy(false); } }
  const page = (path: string) => { if (SITE) void WebBrowser.openBrowserAsync(SITE + path); };
  if (!p) return <Screen back><Loading /></Screen>;
  return (
    <Screen back title="Settings">
      <Card><T v="h2">Who can find you</T>{flag("discoverable", "Show me to people nearby", "Off hides you and your vibes from everyone you are not connected with")}{flag("show_distance", "Show my rough distance", "Off also takes you off the map")}{flag("show_online", "Show when I am online")}<T v="label">How far to look</T><Chips label="How far to look" options={RADIUS_STEPS.map((r) => ({ value: String(r), label: `${r} km` }))} value={String(Number(p.radius_km))} onChange={(r) => set({ radius_km: Number(r) })} /></Card>
      <Card><T v="h2">Location</T><T color={colors.mute}>{me.location ? `${me.location.area_label ?? "Your rough area"}, updated ${timeAgo(me.location.updated_at)}` : "Not set"}</T><Button variant="outline" onPress={() => router.push("/location")}>{me.location ? "Update my location" : "Add my location"}</Button>{me.location && <Button variant="ghost" loading={forget.isPending} onPress={() => forget.mutate(undefined)}>Remove my location</Button>}</Card>
      <Card><T v="h2">Tell me about</T>{flag("notify_vibes", "People nearby with my vibe")}{flag("notify_plans", "New plans that fit me")}{flag("notify_plan_updates", "Changes to plans I am part of")}{flag("notify_sparks", "Sparks and connections")}{flag("notify_messages", "Messages")}<Toggle label="Push notifications on my phone" value={p.push_enabled} onChange={(v) => void push(v)} />{flag("push_previews", "Show names and messages in push", "Off only says that something new is waiting")}</Card>
      <Card><T v="h2">Blocked people</T>{blocks.length ? blocks.map((b) => <Row key={b.id} style={{ justifyContent: "space-between" }}><T v="strong">{b.name}</T><Button small variant="outline" accessibilityLabel={`Unblock ${b.name}`} onPress={() => unblock.mutate(b.id)}>Unblock</Button></Row>) : <T color={colors.mute}>Nobody.</T>}</Card>
      <Card><T v="h2">Your account</T><Button variant="outline" onPress={() => void api.exportMyData().then((d) => Share.share({ title: "My Vibes data", message: JSON.stringify(d, null, 2) })).catch((e) => toast(errorMessage(e)))}>Get a copy of my data</Button><Button variant="outline" onPress={() => router.push("/password")}>Change password</Button><Button variant="danger" onPress={() => setLeaving(true)}>Delete my account</Button>
        {!!SITE && <View><Button variant="ghost" onPress={() => page("/privacy")}>Privacy</Button><Button variant="ghost" onPress={() => page("/terms")}>Terms</Button><Button variant="ghost" onPress={() => page("/guidelines")}>Community guidelines</Button></View>}</Card>
      <Sheet open={leaving} onClose={() => setLeaving(false)} title="Delete your account?" description="Your profile, photos, vibes, chats and connections are erased straight away. Plans you host are cancelled. This cannot be undone."><Field label="Type DELETE to confirm" value={word} onChangeText={setWord} autoCapitalize="characters" autoCorrect={false} /><Button variant="danger" disabled={word !== "DELETE"} loading={busy} onPress={() => void erase()}>Delete everything</Button></Sheet>
    </Screen>
  );
}
