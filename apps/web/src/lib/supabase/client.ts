import { createBrowserClient } from "@supabase/ssr";
import { createApi, type Api } from "@vibes/shared";
import type { SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;
let instance: Api | null = null;

/** Made on first use, so pages can be built without keys. */
export function supabase(): SupabaseClient {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY. See docs/SETUP.md.");
    client = createBrowserClient(url, key);
  }
  return client;
}
export const api = (): Api => (instance ??= createApi(supabase()));
