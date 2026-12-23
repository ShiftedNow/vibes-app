import { notificationPath, type Notification } from "@vibes/shared";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { Platform } from "react-native";
import { api, supabase } from "./supabase";

const KEY = "vibes-push-token";
const phone = Platform.OS === "ios" || Platform.OS === "android";
const projectId = (Constants.expoConfig?.extra?.eas as { projectId?: string } | undefined)?.projectId;

// The app already updates live while it is open, so a push stays quiet then.
if (phone) Notifications.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: true }) });

export type PushState = "on" | "denied" | "unavailable";
/** Links this phone to the account. Only shows the system question when `ask` is set. */
export async function enablePush(ask: boolean): Promise<PushState> {
  if (!phone || !Device.isDevice || !projectId) return "unavailable";
  if (Platform.OS === "android") await Notifications.setNotificationChannelAsync("default", { name: "Vibes", importance: Notifications.AndroidImportance.HIGH });
  let { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (!granted && ask && canAskAgain) ({ granted } = await Notifications.requestPermissionsAsync());
  if (!granted) return "denied";
  try {
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    await api.registerDevice(token, Platform.OS as "ios" | "android");
    await AsyncStorage.setItem(KEY, token);
    return "on";
  } catch (e) {
    console.warn("Push could not be set up", e); // no network, or Firebase is not configured
    return "unavailable";
  }
}
/** Unlinks this phone first, so the next person on it does not get your messages. */
export async function signOut() {
  const token = await AsyncStorage.getItem(KEY);
  if (token) { await api.unregisterDevice(token).catch(() => {}); await AsyncStorage.removeItem(KEY); }
  await supabase.auth.signOut({ scope: "local" });
}

/** Opens the right screen when someone taps a push, also when that is what started the app. */
export function usePushTaps(ready: boolean) {
  const router = useRouter();
  useEffect(() => {
    if (!phone || !ready) return;
    const go = (r: Notifications.NotificationResponse) => {
      const data = r.notification.request.content.data as (Notification["data"] & Pick<Notification, "type">) | undefined;
      if (data?.type) router.push(notificationPath({ type: data.type, data }));
    };
    const first = Notifications.getLastNotificationResponse();
    if (first) { Notifications.clearLastNotificationResponse(); go(first); }
    const sub = Notifications.addNotificationResponseReceivedListener(go);
    return () => sub.remove();
  }, [ready, router]);
}
