import * as Location from "expo-location";
import { api } from "./supabase";

/** Asks once, reads a rough position, and names the area. The server rounds it to about 500 metres before saving. */
export async function shareLocation(): Promise<string | null> {
  const { granted, canAskAgain } = await Location.requestForegroundPermissionsAsync();
  if (!granted) throw new Error(canAskAgain ? "We need your location for this. Or pick a city below." : "Location is off for Vibes. Turn it on in your phone's settings, or pick a city below.");
  const p = (await Location.getLastKnownPositionAsync({ maxAge: 300_000, requiredAccuracy: 1000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
  const { latitude: lat, longitude: lng } = p.coords;
  const place = (await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng }).catch(() => []))[0];
  const label = place?.district || place?.city || place?.region || null;
  await api.setLocation({ lat, lng, label });
  return label;
}
