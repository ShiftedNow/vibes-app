// Sends queued notifications to phones through Expo's push service.
// The database calls this every 10 seconds when something is waiting (private.dispatch_push).
import { createClient } from "jsr:@supabase/supabase-js@2";

type Push = { to: string; title: string; body: string; data: Record<string, unknown> };
type Ticket = { status: "ok" | "error"; message?: string; details?: { error?: string } };

const EXPO_URL = Deno.env.get("EXPO_PUSH_URL") ?? "https://exp.host/--/api/v2/push/send";
const same = (a: string, b: string) => { // constant time
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ (y[i % (y.length || 1)] ?? 0);
  return d === 0;
};

Deno.serve(async (req) => {
  const secret = Deno.env.get("PUSH_DISPATCH_SECRET");
  if (!secret) return Response.json({ error: "PUSH_DISPATCH_SECRET is not set" }, { status: 500 });
  if (req.method !== "POST" || !same(req.headers.get("x-push-secret") ?? "", secret)) return Response.json({ error: "Not allowed" }, { status: 401 });

  const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const { data, error } = await db.rpc("claim_push_batch", { p_limit: 200 });
  if (error) return Response.json({ error: error.message }, { status: 500 });

  const queue = data as Push[], gone: string[] = [];
  let sent = 0, failed = 0;
  for (let i = 0; i < queue.length; i += 100) { // Expo takes 100 at a time
    const batch = queue.slice(i, i + 100);
    const token = Deno.env.get("EXPO_ACCESS_TOKEN");
    try {
      const r = await fetch(EXPO_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(batch.map((m) => ({ ...m, sound: "default", channelId: "default" }))),
      });
      const tickets = ((await r.json()) as { data?: Ticket[] }).data ?? [];
      batch.forEach((m, n) => {
        if (tickets[n]?.status === "ok") sent++;
        else { failed++; if (tickets[n]?.details?.error === "DeviceNotRegistered") gone.push(m.to); }
      });
    } catch (e) { failed += batch.length; console.error("Expo push failed", e instanceof Error ? e.message : e); }
  }
  if (gone.length) await db.rpc("drop_device_tokens", { p_tokens: gone });
  return Response.json({ sent, failed, removed: gone.length });
});
