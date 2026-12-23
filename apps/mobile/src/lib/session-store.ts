import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

type Store = { getItem: (k: string) => Promise<string | null>; setItem: (k: string, v: string) => Promise<void>; removeItem: (k: string) => Promise<void> };
const SIZE = 1800; // the phone keychain takes about 2 KB per entry, and a session is larger

const parts = async (k: string) => Number((await SecureStore.getItemAsync(k)) ?? 0);
/** Keeps the sign-in session in the phone's keychain, split into pieces that fit. */
export const secureStore: Store = {
  async getItem(k) {
    const n = await parts(k);
    if (!n) return null;
    const all = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`)));
    return all.includes(null) ? null : all.join("");
  },
  async setItem(k, v) {
    const before = await parts(k), n = Math.ceil(v.length / SIZE);
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${k}.${i}`, v.slice(i * SIZE, (i + 1) * SIZE));
    await SecureStore.setItemAsync(k, String(n));
    for (let i = n; i < before; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
  },
  async removeItem(k) {
    const n = await parts(k);
    await SecureStore.deleteItemAsync(k);
    for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${k}.${i}`);
  },
};
export const sessionStore: Store = Platform.OS === "web" ? AsyncStorage : secureStore;
