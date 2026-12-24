import { PauseCircle, Unplug, WifiOff } from "lucide-react-native";
import { DMSerifDisplay_400Regular_Italic } from "@expo-google-fonts/dm-serif-display/400Regular_Italic";
import { InstrumentSans_400Regular } from "@expo-google-fonts/instrument-sans/400Regular";
import { InstrumentSans_500Medium } from "@expo-google-fonts/instrument-sans/500Medium";
import { InstrumentSans_600SemiBold } from "@expo-google-fonts/instrument-sans/600SemiBold";
import { focusManager, QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { errorMessage, watchInbox, watchNotifications } from "@vibes/shared";
import type { Session } from "@supabase/supabase-js";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { AppState, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { Button, Empty, Loading, Screen, Toasts } from "@/components/ui";
import { colors } from "@/lib/look";
import { enablePush, signOut, usePushTaps } from "@/lib/push";
import { useMe } from "@/lib/queries";
import { api, configured, supabase } from "@/lib/supabase";

void SplashScreen.preventAutoHideAsync();
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: (n, e) => n < 2 && !/^(P0|28|42)/.test((e as { code?: string }).code ?? "") } } });

export default function Root() {
  const [fonts, fontError] = useFonts({ DMSerifDisplay_400Regular_Italic, InstrumentSans_400Regular, InstrumentSans_500Medium, InstrumentSans_600SemiBold });
  const [session, setSession] = useState<Session | null>();
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => setSession(data.session)).catch(() => setSession(null));
    const { data } = supabase.auth.onAuthStateChange((e, s) => { if (e === "SIGNED_OUT") client.clear(); setSession(s); });
    const app = AppState.addEventListener("change", (s) => focusManager.setFocused(s === "active"));
    return () => { data.subscription.unsubscribe(); app.remove(); };
  }, []);
  const ready = (fonts || !!fontError) && session !== undefined;
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;
  return (
    <SafeAreaProvider><QueryClientProvider client={client}><StatusBar style="dark" />
      {configured ? <Gate session={session} /> : <Screen><Empty icon={Unplug} title="Not connected yet">This build has no backend address. Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY, then start again.</Empty></Screen>}
      <Toasts /></QueryClientProvider></SafeAreaProvider>
  );
}

/** Decides which screens exist for you: signed out, still setting up, or in. The database checks every request on its own. */
function Gate({ session }: { session: Session | null }) {
  const signedIn = !!session, me = useMe(signedIn), userId = session?.user.id;
  const paused = me.data && me.data.status !== "active", member = signedIn && !!me.data && !paused;
  useLive(member ? userId : undefined);
  usePushTaps(member);
  if (signedIn && me.isPending) return <View style={{ flex: 1, justifyContent: "center", backgroundColor: colors.bg }}><Loading /></View>;
  if (signedIn && me.isError) return <Screen><Empty icon={WifiOff} title="No connection" action={<><Button loading={me.isFetching} onPress={() => void me.refetch()}>Try again</Button><Button variant="ghost" onPress={() => void supabase.auth.signOut({ scope: "local" })}>Sign out</Button></>}>{errorMessage(me.error)}</Empty></Screen>;
  if (signedIn && paused) return <Screen><Empty icon={PauseCircle} title="Your account is paused" action={<Button variant="outline" onPress={() => void signOut()}>Sign out</Button>}>{me.data!.suspended_until ? `Something you did broke the community guidelines. You can use Vibes again on ${new Date(me.data!.suspended_until).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}.` : "This account has been closed for breaking the community guidelines."}</Empty></Screen>;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Protected guard={!signedIn}><Stack.Screen name="index" /><Stack.Screen name="sign-in" /><Stack.Screen name="sign-up" /><Stack.Screen name="forgot" /></Stack.Protected>
      <Stack.Protected guard={signedIn && !me.data}><Stack.Screen name="onboarding" /></Stack.Protected>
      <Stack.Protected guard={member}>
        <Stack.Screen name="(tabs)" /><Stack.Screen name="people/[id]" /><Stack.Screen name="plans/new" options={{ presentation: "modal" }} /><Stack.Screen name="plans/[id]" /><Stack.Screen name="plans/edit/[id]" options={{ presentation: "modal" }} />
        <Stack.Screen name="chats/[id]" /><Stack.Screen name="sparks" /><Stack.Screen name="notifications" /><Stack.Screen name="settings" /><Stack.Screen name="password" /><Stack.Screen name="edit-profile" options={{ presentation: "modal" }} /><Stack.Screen name="location" options={{ presentation: "modal" }} />
      </Stack.Protected>
    </Stack>
  );
}

/** Keeps badges, lists and presence fresh while the app is open. */
function useLive(userId?: string) {
  const qc = useQueryClient();
  useEffect(() => {
    if (!userId) return;
    let off = false, stops: (() => void)[] = [];
    const refresh = (...keys: string[]) => { for (const k of keys) void qc.invalidateQueries({ queryKey: [k] }); };
    void supabase.realtime.setAuth().then(() => {
      if (off) return;
      stops = [watchNotifications(supabase, userId, (n) => {
        refresh("notifications", "unread");
        if (n.type.startsWith("spark")) refresh("sparks", "conversations", "person", "discover");
        if (n.type.startsWith("plan")) refresh("plan", "plans", "my-plans");
        if (n.type === "vibe_match") refresh("discover", "feed", "vibes");
      }, () => refresh("notifications", "unread")), watchInbox(supabase, userId, () => refresh("conversations", "unread"))];
    });
    const here = () => { if (AppState.currentState !== "background") void api.touchPresence().catch(() => {}); };
    here();
    const beat = setInterval(here, 120_000), app = AppState.addEventListener("change", (s) => { if (s === "active") { here(); void qc.invalidateQueries(); } });
    void enablePush(false); // refreshes the phone's address if they said yes before
    return () => { off = true; stops.forEach((f) => f()); clearInterval(beat); app.remove(); };
  }, [userId, qc]);
}
