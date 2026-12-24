// Sends queued notifications to phones through Expo's push service.
// The database calls this every 10 seconds when something is waiting (private.dispatch_push).
type Push = { to: string; title: string; body: string; data: Record<string, unknown> };
type Ticket = { status: "ok" | "error"; message?: string; details?: { error?: string } };

const EXPO_URL = Deno.env.get("EXPO_PUSH_URL") || "https://exp.host/--/api/v2/push/send";
const same = (a: string, b: string) => { // constant time
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ (y[i % (y.length || 1)] ?? 0);
  return d === 0;
};

/** Runs a database function as the service role. Two calls do not need a client library. */
async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const r = await fetch(`${Deno.env.get("SUPABASE_URL")}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json" }, body: JSON.stringify(args),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${fn}: ${text}`);
  return (text ? JSON.parse(text) : null) as T;
}

/** Expo takes 600 a second for a project. When it says "slow down" (429) or stumbles, wait and try again. */
async function post(body: string): Promise<Response> {
  const token = Deno.env.get("EXPO_ACCESS_TOKEN");
  for (let n = 0; ; n++) {
    const r = await fetch(EXPO_URL, { method: "POST", body, headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    if (n === 3 || (r.status !== 429 && r.status < 500)) return r;
    await r.body?.cancel();
    await new Promise((done) => setTimeout(done, 500 * 2 ** n * (1 + Math.random())));
  }
}

/** Hands up to 100 pushes to Expo. */
async function send(batch: Push[]): Promise<{ sent: number; failed: number; gone: string[] }> {
  const gone: string[] = [];
  let sent = 0;
  try {
    const r = await post(JSON.stringify(batch.map((m) => ({ ...m, sound: "default", channelId: "default" }))));
    const tickets = ((await r.json()) as { data?: Ticket[] }).data ?? [];
    batch.forEach((m, n) => {
      if (tickets[n]?.status === "ok") sent++;
      else if (tickets[n]?.details?.error === "DeviceNotRegistered") gone.push(m.to);
    });
  } catch (e) { console.error("Expo push failed", e instanceof Error ? e.message : e); }
  return { sent, failed: batch.length - sent, gone };
}

Deno.serve(async (req) => {
  const secret = Deno.env.get("PUSH_DISPATCH_SECRET");
  if (!secret) return Response.json({ error: "PUSH_DISPATCH_SECRET is not set" }, { status: 500 });
  if (req.method !== "POST" || !same(req.headers.get("x-push-secret") ?? "", secret)) return Response.json({ error: "Not allowed" }, { status: 401 });

  const gone: string[] = [], until = Date.now() + 20_000;
  let sent = 0, failed = 0;
  for (;;) { // batch after batch until the queue is empty; the next call picks up whatever is left
    let queue: Push[];
    try { queue = await rpc<Push[]>("claim_push_batch", { p_limit: 500 }); }
    catch (e) { console.error(e); return Response.json({ error: "Could not read the queue" }, { status: 500 }); }
    const batches: Push[][] = [];
    for (let i = 0; i < queue.length; i += 100) batches.push(queue.slice(i, i + 100)); // Expo takes 100 at a time
    for (const r of await Promise.all(batches.map(send))) { sent += r.sent; failed += r.failed; gone.push(...r.gone); }
    if (!queue.length || Date.now() > until) break;
  }
  if (gone.length) await rpc("drop_device_tokens", { p_tokens: gone });
  return Response.json({ sent, failed, removed: gone.length });
});
