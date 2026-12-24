import { createClient } from "@supabase/supabase-js";
import { createApi } from "@vibes/shared";
import { AppState } from "react-native";
import { sessionStore } from "./session-store";

const url = process.env.EXPO_PUBLIC_SUPABASE_URL, key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
export const configured = !!url && !!key;
export const SITE = process.env.EXPO_PUBLIC_SITE_URL ?? "";

// A placeholder address keeps the app from crashing before it is set up. The first screen explains what is missing.
export const supabase = createClient(url || "http://not-set.invalid", key || "not-set", {
  auth: { storage: sessionStore, storageKey: "vibes-session", autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
});
export const api = createApi(supabase);

// Tokens only refresh while the app is open
AppState.addEventListener("change", (s) => { if (s === "active") void supabase.auth.startAutoRefresh(); else void supabase.auth.stopAutoRefresh(); });
