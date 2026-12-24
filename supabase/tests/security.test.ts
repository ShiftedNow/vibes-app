import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApi, watchNotifications } from "../../packages/shared/src";
import { account, admin, anon, cleanUp, connect, inHours, north, ocean, person, sql, until, type TestUser } from "./helpers";

const home = ocean();
let ana: TestUser, ben: TestUser, eve: TestUser, chat: string;
beforeAll(async () => {
  [ana, ben, eve] = await Promise.all([person("Ana", home), person("Ben", north(home, 1)), person("Eve")]);
  chat = await connect(ana, ben);
  await ana.api.sendMessage(chat, "Our secret", crypto.randomUUID());
});
afterAll(cleanUp);

describe("every table is closed by default", () => {
  const tables = sql("select string_agg(tablename, ',' order by tablename) from pg_tables where schemaname = 'public' and tablename <> 'spatial_ref_sys'").split(",");
  const readable = ["conversation_participants", "conversations", "interests", "messages", "notifications", "profile_prompts", "profiles", "user_interests", "user_preferences", "vibe_categories", "vibe_presets"];

  it("has Row Level Security on every table", () => {
    expect(sql("select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity and c.relname <> 'spatial_ref_sys'")).toBe("0");
  });
  it("lets a signed-in stranger read only their own rows and reference data", async () => {
    for (const t of tables) {
      const { data, error } = await eve.db.from(t).select("*").limit(50);
      if (!readable.includes(t)) { expect(error?.code, t).toBe("42501"); continue; }
      expect(error, t).toBeNull();
      if (["interests", "vibe_categories", "vibe_presets"].includes(t)) continue;
      for (const row of data!) expect([row.id, row.user_id], t).toContain(eve.id);
    }
  });
  it("lets nobody write to a table directly, except their own preferences", async () => {
    for (const t of tables) {
      const { error } = await eve.db.from(t).insert({});
      expect(error?.code, `insert ${t}`).toBe("42501");
      const del = await eve.db.from(t).delete().not("created_at", "is", null);
      expect(del.error, `delete ${t}`).not.toBeNull();
    }
    await eve.api.updatePreferences(ana.id, { discoverable: false });
    expect((await ana.api.preferences()).discoverable).toBe(true);
    await eve.api.updatePreferences(eve.id, { discoverable: false });
    expect((await eve.api.preferences()).discoverable).toBe(false);
  });
  it("shows signed-out visitors only reference data", async () => {
    const out = anon();
    for (const t of tables) {
      const { error } = await out.from(t).select("*").limit(1);
      if (["interests", "vibe_categories", "vibe_presets"].includes(t)) expect(error, t).toBeNull(); else expect(error?.code, t).toBe("42501");
    }
  });
});

describe("functions", () => {
  it("cannot be called signed out", async () => {
    const names = sql("select string_agg(distinct p.proname, ',') from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute') and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')");
    expect(names).toBe("");
    await expect(createApi(anon()).discover()).rejects.toMatchObject({ code: "42501" });
  });
  it("keeps server-only functions from people", async () => {
    for (const [fn, args] of [["claim_push_batch", {}], ["drop_device_tokens", { p_tokens: [] }]] as const) expect((await eve.db.rpc(fn, args)).error?.code).toBe("42501");
  });
  it("does not expose the private schema", async () => {
    expect((await eve.db.schema("private" as "public").rpc("maintenance")).error).not.toBeNull();
  });
  it("keeps moderation for moderators", async () => {
    await expect(eve.api.adminOverview()).rejects.toMatchObject({ code: "42501" });
    await expect(eve.api.adminModerate(ana.id, "ban")).rejects.toMatchObject({ code: "42501" });
  });
});

describe("accounts", () => {
  it("refuses under 18s, whatever the app sends", async () => {
    const kid = await account();
    const d = new Date(); d.setFullYear(d.getFullYear() - 18); d.setDate(d.getDate() + 1);
    const { error } = await kid.db.rpc("save_my_profile", { p: { display_name: "Kid", birthdate: d.toISOString().slice(0, 10) } });
    expect(error?.message).toMatch(/18 or over/);
  });
  it("does not let someone change their birthday or make themselves a moderator", async () => {
    await eve.db.rpc("save_my_profile", { p: { birthdate: "1980-01-01", role: "admin", verification: "verified", status: "active" } });
    expect(await eve.api.myProfile()).toMatchObject({ birthdate: "1995-04-02", role: "member", verification: "none" });
  });
  it("only accepts a photo from your own folder", async () => {
    await expect(eve.api.saveProfile({ photo_path: `${ana.id}/x.jpg` })).rejects.toThrow(/not yours/);
    const up = await eve.db.storage.from("avatars").upload(`${ana.id}/evil.png`, new Blob(["x"], { type: "image/png" }));
    expect(up.error).not.toBeNull();
    const html = await eve.db.storage.from("avatars").upload(`${eve.id}/x.html`, new Blob(["<script>"], { type: "text/html" }));
    expect(html.error).not.toBeNull();
  });
  it("hides profiles from people with no reason to see them", async () => {
    await expect(eve.api.person(ana.id)).rejects.toMatchObject({ code: "P0404" });
    const seen = await ben.api.person(ana.id);
    expect(seen.name).toBe("Ana");
    expect(JSON.stringify(seen)).not.toMatch(/birthdate|"lat"|email/);
  });
});

describe("messages", () => {
  it("cannot be read, sent or listened to by outsiders", async () => {
    expect(await eve.api.messages(chat)).toEqual([]);
    expect(await eve.api.conversation(chat)).toBeNull();
    await expect(eve.api.sendMessage(chat, "hi", crypto.randomUUID())).rejects.toMatchObject({ code: "P0404" });
    await eve.db.realtime.setAuth();
    const join = (topic: string) => new Promise<string>((done) => { eve.db.channel(topic, { config: { private: true } }).subscribe((s) => { if (s !== "CLOSED") done(s); }); });
    expect(await join(`conversation:${chat}`)).toBe("CHANNEL_ERROR");
    expect(await join(`user:${ana.id}`)).toBe("CHANNEL_ERROR"); // someone else's live updates
    await eve.db.removeAllChannels();
  });
  it("cannot be faked into someone's live updates", async () => {
    const got: string[] = [];
    let ready = false;
    const stop = watchNotifications(ben.db, ben.id, (n) => got.push(n.title), () => { ready = true; });
    await until(() => ready);
    const fake = { type: "broadcast", event: "notification", payload: { title: "Fake" } } as const;
    const ch = ana.db.channel(`user:${ben.id}`, { config: { private: true } });
    await ch.send(fake).catch(() => {});
    const own = ben.db.channel(`user:${ben.id}`, { config: { private: true } });
    await own.send(fake).catch(() => {});
    const open = ana.db.channel(`user:${ben.id}`); // a public channel of the same name
    await new Promise((r) => { open.subscribe(r); setTimeout(r, 3000); });
    await open.send(fake).catch(() => {});
    await new Promise((r) => setTimeout(r, 800));
    expect(got).toEqual([]);
    stop(); await ana.db.removeAllChannels();
  });
  it("can only be deleted by their sender", async () => {
    const m = (await ana.api.messages(chat)).find((x) => x.body === "Our secret")!;
    await ben.api.deleteMessage(m.id);
    expect((await ana.api.messages(chat)).some((x) => x.id === m.id)).toBe(true);
  });
});

describe("location privacy", () => {
  it("stores only a coarse position and never returns it to others", async () => {
    const stored = sql(`select extensions.st_y(geog::extensions.geometry) || ',' || extensions.st_x(geog::extensions.geometry) from user_locations where user_id = '${ana.id}'`).split(",").map(Number);
    for (const v of stored) expect(Math.abs(v / 0.005 - Math.round(v / 0.005))).toBeLessThan(1e-6);
    await ana.api.publishVibe({ title: "Harbour walk", category: "wellness", slot: "hour" });
    const found = (await ben.api.discover({ radius_km: 10 })).people.find((p) => p.id === ana.id)!;
    expect(found.distance_km! % 0.5).toBe(0);
    expect(Object.keys(found.cell!).sort()).toEqual(["lat", "lng"]);
    for (const v of Object.values(found.cell!)) expect(Math.abs(v * 100 - Math.round(v * 100))).toBeLessThan(1e-6);
    await ana.api.updatePreferences(ana.id, { show_distance: false });
    expect((await ben.api.discover({ radius_km: 10 })).people.find((p) => p.id === ana.id)).toMatchObject({ distance_km: null, cell: null });
    await ana.api.updatePreferences(ana.id, { show_distance: true });
  });
  it("shows a plan's meeting point only to people who are going", async () => {
    const plan = await ana.api.createPlan({ title: "Quiet dinner", category: "food-drink", starts_at: inHours(5), ends_at: inHours(7), area_label: "Old town", meeting_point: "12 Secret Street" });
    expect(plan.private?.meeting_point).toBe("12 Secret Street");
    expect(JSON.stringify(await ben.api.plan(plan.id))).not.toContain("Secret Street");
    await ben.api.joinPlan(plan.id);
    expect(JSON.stringify(await ben.api.plan(plan.id))).not.toContain("Secret Street");
    expect((await ana.api.respondToRequest(plan.id, ben.id, true)).going).toBe(2);
    expect((await ben.api.plan(plan.id)).private?.meeting_point).toBe("12 Secret Street");
    await ben.api.leavePlan(plan.id);
    expect(JSON.stringify(await ben.api.plan(plan.id))).not.toContain("Secret Street");
  });
});

describe("your data", () => {
  it("exports and then erases everything", async () => {
    const zed = await person("Zed", home);
    const talk = await connect(zed, ana);
    await zed.api.sendMessage(talk, "Goodbye soon", crypto.randomUUID());
    await zed.api.uploadPhoto(zed.id, new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" }), "image/png", "me");
    const plan = await zed.api.createPlan({ title: "Never happens", category: "chill", starts_at: inHours(5), ends_at: inHours(6), area_label: "Here", approval_required: false });
    await ana.api.joinPlan(plan.id);
    const data = await zed.api.exportMyData();
    expect(data).toMatchObject({ profile: { display_name: "Zed" }, messages_sent: [{ body: "Goodbye soon" }] });
    await zed.api.deleteAccount(zed.id);
    expect((await admin.auth.admin.getUserById(zed.id)).data.user).toBeNull();
    expect((await admin.from("profiles").select("id").eq("id", zed.id)).data).toEqual([]);
    expect((await admin.from("messages").select("id").eq("sender_id", zed.id)).data).toEqual([]);
    expect((await admin.storage.from("avatars").list(zed.id)).data).toEqual([]);
    expect((await ana.api.notifications()).some((n) => n.type === "plan_cancelled")).toBe(true);
  });
});
