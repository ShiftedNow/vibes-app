import { randomUUID } from "expo-crypto";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { api } from "./supabase";

/** Pick, crop, shrink and upload. Re-saving also drops the place a photo was taken. Returns null if they changed their mind. */
export async function choosePhoto(userId: string): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [4, 5], quality: 1 });
  const a = picked.assets?.[0];
  if (picked.canceled || !a) return null;
  const context = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > 1200) context.resize(a.width >= a.height ? { width: 1200 } : { height: 1200 });
  const small = await (await context.renderAsync()).saveAsync({ compress: 0.82, format: SaveFormat.JPEG });
  const path = await api.uploadPhoto(userId, await (await fetch(small.uri)).arrayBuffer(), "image/jpeg", randomUUID());
  await api.saveProfile({ photo_path: path });
  return path;
}
