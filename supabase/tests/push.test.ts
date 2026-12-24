import { createServer } from "node:http";
import { afterAll, beforeAll, expect, it } from "vitest";
import { admin, cleanUp, connect, env, ocean, person, sql, until } from "./helpers";

// The whole way from a message to a phone, with a stand-in for Expo's push service on port 9911.
// Needs supabase/functions/.env (copy .env.example) before "npm run db:start".
type Sent = { to: string; title: string; body: string; data: { conversation_id?: string } };
const sent: Sent[] = [], secret = "local-secret-for-tests", run = Math.random().toString(36).slice(2);
const live = `ExponentPushToken[live-${run}]`, dead = `ExponentPushToken[gone-${run}]`;
let busy = true; // the first call is told to slow down, so every run also proves the retry
const expo = createServer((req, res) => {
  if (busy) { busy = false; res.statusCode = 429; return void res.end("{}"); }
  let body = "";
  req.on("data", (d) => (body += d)).on("end", () => {
    const batch = JSON.parse(body) as Sent[];
    sent.push(...batch);
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ data: batch.map((m) => (m.to === dead ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok", id: "x" })) }));
  });
});
const forget = () => sql("delete from vault.secrets where name in ('vibes_push_url', 'vibes_push_secret')");
beforeAll(async () => { await new Promise<void>((r) => expo.listen(9911, "0.0.0.0", r)); });
afterAll(async () => { forget(); expo.close(); await cleanUp(); });

it("refuses callers without the secret", async () => {
  const call = (headers: Record<string, string>) => fetch(`${env.API_URL}/functions/v1/push-dispatch`, { method: "POST", headers });
  expect((await call({})).status).toBe(401);
  expect((await call({ "x-push-secret": "wrong" })).status).toBe(401);
});

// Shares the queue with the test below, so both live in this file
it("claims each notification once and respects preview privacy", async () => {
  const [a, b] = await Promise.all([person("Pia", ocean()), person("Quin")]);
  const chat = await connect(a, b);
  await b.api.registerDevice(`ExponentPushToken[${b.id}]`, "ios");
  await expect(b.api.registerDevice("nonsense", "ios")).rejects.toThrow(/not valid/);
  sql(`update conversation_participants set last_read_at = now() - interval '1 minute' where user_id = '${b.id}'`);
  await a.api.sendMessage(chat, "Private words", crypto.randomUUID());
  const claim = async () => ((await admin.rpc("claim_push_batch", { p_limit: 500 }).throwOnError()).data as { to: string; body: string }[]).filter((m) => m.to.includes(b.id));
  expect(await claim()).toMatchObject([{ title: "Pia", body: "Private words" }]);
  expect(await claim()).toEqual([]);
  await b.api.updatePreferences(b.id, { push_previews: false });
  await a.api.sendMessage(chat, "More private words", crypto.randomUUID());
  expect(JSON.stringify(await claim())).not.toMatch(/Pia|private words/i);
});

it("sends a message to the other person's phone, once, and forgets dead devices", async () => {
  const at = ocean();
  const [a, b] = await Promise.all([person("Ana", at), person("Bo", at)]);
  const chat = await connect(a, b);
  await b.api.registerDevice(live, "ios");
  await b.api.registerDevice(dead, "android");
  forget();
  // The database reaches the function through the local gateway
  sql(`select vault.create_secret('http://supabase_kong_vibes:8000/functions/v1/push-dispatch', 'vibes_push_url'), vault.create_secret('${secret}', 'vibes_push_secret')`);

  // Someone who read the chat in the last few seconds is looking at it, so they get no push
  const lookAway = () => sql(`update public.conversation_participants set last_read_at = now() - interval '1 minute' where conversation_id = '${chat}'`);
  lookAway();
  await a.api.sendMessage(chat, "Running five minutes late", crypto.randomUUID());
  const push = await until(() => sent.find((m) => m.to === live), 25_000);
  expect(push).toMatchObject({ title: "Ana", body: "Running five minutes late", data: { conversation_id: chat } });
  await until(() => sql(`select count(*) from public.device_tokens where user_id = '${b.id}'`) === "1");

  // With previews off, a push says nothing about who or what
  await b.api.updatePreferences(b.id, { push_previews: false });
  await b.api.markConversationRead(chat);
  lookAway();
  await a.api.sendMessage(chat, "Table by the window", crypto.randomUUID());
  const hidden = await until(() => sent.filter((m) => m.to === live)[1], 25_000);
  expect(hidden).toMatchObject({ title: "Vibes", body: "Something new is waiting for you" });
  expect(JSON.stringify(sent)).not.toContain("Table by the window");
  expect(sent.filter((m) => m.to === live)).toHaveLength(2);
}, 70_000);
