import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { joinChat, watchNotifications, type Message, type Notification } from "../../packages/shared/src";
import { admin, cleanUp, connect, inHours, north, ocean, person, sql, until, type TestUser } from "./helpers";

afterAll(cleanUp);
const ids = (d: { people: { id: string }[] }) => d.people.map((p) => p.id);

describe("vibes", () => {
  let me: TestUser;
  beforeAll(async () => { me = await person("Mo", ocean()); });

  it("keeps one per time slot, so tonight and the weekend can both be set", async () => {
    await me.api.publishVibe({ title: "Jazz bar", category: "night-out", slot: "tonight" });
    await me.api.publishVibe({ title: "Long hike", category: "adventure", slot: "weekend" });
    await me.api.publishVibe({ title: "Tacos", category: "food-drink", slot: "tonight" });
    expect((await me.api.myVibes()).map((v) => v.title).sort()).toEqual(["Long hike", "Tacos"]);
  });
  it("can be paused and cancelled", async () => {
    const v = await me.api.publishVibe({ title: "Reading", category: "chill", slot: "tomorrow" });
    expect((await me.api.updateVibe(v.id, { availability: "busy" })).availability).toBe("busy");
    await me.api.cancelVibe(v.id);
    expect((await me.api.myVibes()).some((x) => x.id === v.id)).toBe(false);
  });
  it("checks custom times on the server", async () => {
    const bad = await me.db.rpc("publish_vibe", { p_title: "Forever", p_category: "chill", p_slot: "custom", p_tz: "Europe/London", p_ends_at: inHours(200) });
    expect(bad.error?.message).toMatch(/up to 3 days/);
  });
  it("works out windows in the person's own time zone", () => {
    const w = (slot: string, tz: string, now: string) => sql(`select starts_at at time zone '${tz}' || ' / ' || (ends_at at time zone '${tz}') from private.vibe_window('${slot}', '${tz}', '${now}')`);
    expect(w("tonight", "Asia/Kathmandu", "2026-06-10 06:00+00")).toBe("2026-06-10 17:00:00 / 2026-06-11 03:00:00");
    expect(w("tonight", "America/New_York", "2026-06-11 05:00+00")).toBe("2026-06-11 01:00:00 / 2026-06-11 03:00:00");
    expect(w("tomorrow", "Europe/London", "2026-06-10 12:00+00")).toBe("2026-06-11 06:00:00 / 2026-06-12 03:00:00");
    expect(w("weekend", "Europe/London", "2026-06-08 09:00+00")).toBe("2026-06-12 17:00:00 / 2026-06-15 03:00:00");
    expect(w("weekend", "Europe/London", "2026-06-14 11:00+00")).toBe("2026-06-14 12:00:00 / 2026-06-15 03:00:00");
  });
});

describe("discovery", () => {
  const home = ocean();
  let me: TestUser, twin: TestUser, similar: TestUser, far: TestUser, busy: TestUser;
  beforeAll(async () => {
    [me, twin, similar, far, busy] = await Promise.all([
      person("Me", home, ["coffee", "startups"]), person("Twin", north(home, 1), ["coffee", "startups"]), person("Similar", north(home, 1)),
      person("Far", north(home, 8), ["coffee"]), person("Busy", north(home, 1)),
    ]);
    await me.api.publishVibe({ title: "Coffee and ideas", category: "food-drink", slot: "hour" });
    await twin.api.publishVibe({ title: "Coffee and ideas", category: "food-drink", slot: "hour", connection_types: ["networking"] });
    await similar.api.publishVibe({ title: "Philosophy", category: "deep-talk", slot: "hour", connection_types: ["friends"] });
    await far.api.publishVibe({ title: "Coffee and ideas", category: "food-drink", slot: "hour" });
    await busy.api.publishVibe({ title: "Brunch", category: "food-drink", slot: "hour", availability: "busy" });
  });

  it("uses a 3 km radius by default and widens on request", async () => {
    const near = await me.api.discover();
    expect(near.radius_km).toBe(3);
    expect(ids(near)).toContain(twin.id);
    expect(ids(near)).not.toContain(far.id);
    expect(ids(await me.api.discover({ radius_km: 10 }))).toContain(far.id);
  });
  it("puts the closest match first and explains why", async () => {
    const { people } = await me.api.discover();
    expect(people[0]).toMatchObject({ id: twin.id, same_vibe: true, shared_interests: ["coffee", "startups"] });
    expect(people[0]!.score).toBeGreaterThan(people.find((p) => p.id === similar.id)!.score);
  });
  it("filters by category, connection type, time and availability", async () => {
    expect(ids(await me.api.discover({ category: "deep-talk" }))).toEqual([similar.id]);
    expect(ids(await me.api.discover({ connection: "networking" }))).not.toContain(similar.id);
    expect(ids(await me.api.discover({ available_only: true }))).not.toContain(busy.id);
    await similar.api.publishVibe({ title: "Lazy Sunday", category: "chill", slot: "custom", starts_at: inHours(24 * 12), ends_at: inHours(24 * 12 + 3) });
    expect(ids(await me.api.discover({ category: "chill" }))).toEqual([similar.id]);
    expect(ids(await me.api.discover({ category: "chill", when: "now" }))).toEqual([]);
  });
  it("respects the discovery switch, expiry and passes", async () => {
    await similar.api.updatePreferences(similar.id, { discoverable: false });
    expect(ids(await me.api.discover())).not.toContain(similar.id);
    await similar.api.updatePreferences(similar.id, { discoverable: true });
    await me.api.passPerson(similar.id);
    expect(ids(await me.api.discover())).not.toContain(similar.id);
    await me.api.resetPasses();
    expect(ids(await me.api.discover())).toContain(similar.id);
    sql(`update vibes set starts_at = now() - interval '2 hours', ends_at = now() - interval '1 minute' where user_id = '${busy.id}'`);
    expect(ids(await me.api.discover())).not.toContain(busy.id);
    sql("select private.maintenance()");
    expect(sql(`select status from vibes where user_id = '${busy.id}'`)).toBe("expired");
  });
  it("uses the geographic index", () => {
    const plan = sql("set enable_seqscan = off; explain select user_id from user_locations where extensions.st_dwithin(geog, extensions.st_makepoint(0, 0)::extensions.geography, 3000)");
    expect(plan).toContain("user_locations_geog");
  });
});

describe("matching notifications", () => {
  it("tells matching people nearby once, and nobody else", async () => {
    const home = ocean();
    const [host, match, fan, off, stranger, far] = await Promise.all([
      person("Host", home), person("Match", north(home, 1)), person("Fan", north(home, 1), ["hiking"]), person("Off", north(home, 1), ["hiking"]),
      person("Stranger", north(home, 1), ["books"]), person("Far", north(home, 9), ["hiking"]),
    ]);
    await off.api.updatePreferences(off.id, { notify_vibes: false });
    await match.api.publishVibe({ title: "Hill walk", category: "adventure", slot: "tonight" });
    const vibes = async (u: TestUser) => (await u.api.notifications()).filter((n) => n.type === "vibe_match");
    const before = (await vibes(fan)).length; // Match's own vibe already reached the fan
    expect(before).toBe(1);
    await host.api.publishVibe({ title: "Hill walk", category: "adventure", slot: "tonight" });
    expect((await vibes(match))[0]).toMatchObject({ title: "Someone near you is feeling the same vibe", body: "“Hill walk” tonight" });
    expect((await vibes(host))[0]?.title).toBe("Someone near you is feeling the same vibe");
    await host.api.publishVibe({ title: "Hill walk", category: "adventure", slot: "tonight" });
    expect(await vibes(match)).toHaveLength(1); // publishing again is not news
    expect(await vibes(fan)).toHaveLength(before);
    for (const u of [off, stranger, far]) expect(await vibes(u), u.name).toEqual([]);
    expect(JSON.stringify(await vibes(fan))).not.toMatch(/Host|Match/); // never says who
  });
  it("arrive live, and can be read", async () => {
    const home = ocean();
    const [a, b] = await Promise.all([person("Ada", home), person("Bo", north(home, 1))]);
    await b.api.publishVibe({ title: "Chess", category: "play", slot: "hour" });
    await b.db.realtime.setAuth();
    const got: Notification[] = [];
    let ready = false;
    const stop = watchNotifications(b.db, b.id, (n) => got.push(n), () => { ready = true; });
    await until(() => ready);
    await a.api.sendSpark(b.id, "Rematch?");
    await until(() => got.length > 0);
    expect(got[0]).toMatchObject({ type: "spark_received", title: "Ada sent you a spark" });
    expect((await b.api.unread()).notifications).toBe(1);
    await b.api.markNotificationsRead();
    expect((await b.api.unread()).notifications).toBe(0);
    stop();
  });
});

describe("sparks", () => {
  const home = ocean();
  let a: TestUser, b: TestUser, c: TestUser;
  beforeAll(async () => {
    [a, b, c] = await Promise.all([person("Ari", home), person("Bea", north(home, 1)), person("Cal", north(home, 1))]);
    await Promise.all([a, b, c].map((u) => u.api.publishVibe({ title: "Board games", category: "play", slot: "hour" })));
  });
  it("become a connection with a chat when accepted", async () => {
    expect((await a.api.sendSpark(b.id, "Catan?")).status).toBe("sent");
    await expect(a.api.sendSpark(b.id)).rejects.toThrow(/already sent/);
    const spark = (await b.api.sparks()).received[0]!;
    expect(spark).toMatchObject({ message: "Catan?", person: { name: "Ari" } });
    await expect(c.api.respondSpark(spark.id, true)).rejects.toThrow(/no longer open/);
    const { conversation_id } = await b.api.respondSpark(spark.id, true);
    expect((await a.api.messages(conversation_id!))[0]?.body).toBe("Catan?");
    expect((await a.api.sparks()).connections.map((x) => x.id)).toEqual([b.id]);
    expect((await a.api.notifications())[0]?.title).toBe("You and Bea are connected");
  });
  it("connect at once when both people send one", async () => {
    await a.api.sendSpark(c.id);
    expect((await c.api.sendSpark(a.id, "Same!")).status).toBe("connected");
  });
  it("decline quietly", async () => {
    await b.api.sendSpark(c.id);
    await c.api.respondSpark((await c.api.sparks()).received[0]!.id, false);
    expect((await b.api.sparks()).sent).toHaveLength(1); // still looks pending
    expect((await b.api.person(c.id)).relationship).toBe("spark_sent");
    expect((await b.api.notifications()).some((n) => n.type === "spark_accepted" && n.title.includes("Cal"))).toBe(false);
  });
  it("are limited to 20 a day and refuse links", async () => {
    const d = await person("Dee", home);
    await expect(d.db.rpc("send_spark", { p_to: b.id, p_message: "see https://spam.example" }).throwOnError()).rejects.toThrow(/Links/);
    sql(`insert into private.rate_events (user_id, action) select '${d.id}', 'spark' from generate_series(1, 20)`);
    await expect(d.api.sendSpark(b.id)).rejects.toMatchObject({ code: "P0429" });
  });
});

describe("chat", () => {
  it("delivers live, remembers, pages, and shows reads and typing", async () => {
    const [a, b] = await Promise.all([person("Ida", ocean()), person("Jon")]);
    const chat = await connect(a, b);
    const got: Message[] = [], reads: string[] = [], typing: string[] = [];
    let present: string[] = [], ready = 0;
    await Promise.all([a.db.realtime.setAuth(), b.db.realtime.setAuth()]);
    const nothing = { onMessage() {}, onRead() {}, onTyping() {}, onPresent() {} };
    const roomB = joinChat(b.db, chat, b.id, { ...nothing, onMessage: (m) => got.push(m), onReady: () => ready++ });
    const roomA = joinChat(a.db, chat, a.id, { ...nothing, onRead: (u) => reads.push(u), onTyping: (u) => typing.push(u), onPresent: (p) => { present = p; }, onReady: () => ready++ });
    await until(() => ready === 2 && present.length === 2);
    roomB.typing();
    await until(() => typing.includes(b.id));
    await a.api.sendMessage(chat, "First", crypto.randomUUID());
    await until(() => got[0]?.body === "First");
    expect((await b.api.conversations())[0]).toMatchObject({ id: chat, person: { name: "Ida" } });
    expect((await b.api.unread()).messages).toBe(1);
    await b.api.markConversationRead(chat);
    await until(() => reads.includes(b.id));
    expect((await b.api.unread()).messages).toBe(0);
    roomA.leave(); roomB.leave();

    const once = crypto.randomUUID();
    const [x, y] = [await a.api.sendMessage(chat, "Retry me", once), await a.api.sendMessage(chat, "Retry me", once)];
    expect(x.id).toBe(y.id);
    sql(`insert into messages (conversation_id, sender_id, body, created_at) select '${chat}', '${a.id}', 'old ' || i, now() - interval '1 day' - i * interval '1 minute' from generate_series(1, 90) i`);
    const seen = new Set<string>();
    let page = await b.api.messages(chat);
    while (page.length) { page.forEach((m) => seen.add(m.id)); page = await b.api.messages(chat, page.at(-1)); }
    expect(seen.size).toBe(Number(sql(`select count(*) from messages where conversation_id = '${chat}'`)));
  });
});

describe("plans", () => {
  const home = ocean();
  let host: TestUser, a: TestUser, b: TestUser;
  const plan = (over = {}) => ({ title: "Evening walk", category: "wellness", starts_at: inHours(4), ends_at: inHours(6), area_label: "Riverside", max_participants: 2, approval_required: false, ...over });
  beforeAll(async () => { [host, a, b] = await Promise.all([person("Hana", home), person("Abe", north(home, 1), ["walking"]), person("Bix", north(home, 1))]); });

  it("alerts people whose interests fit, then fills up and opens a group chat", async () => {
    const p = await host.api.createPlan(plan());
    expect((await a.api.notifications())[0]).toMatchObject({ type: "plan_nearby", title: "New plan near you: Evening walk" });
    expect(await b.api.notifications()).toEqual([]);
    expect((await b.api.plans()).plans.map((x) => x.id)).toContain(p.id);
    const joined = await a.api.joinPlan(p.id);
    expect(joined).toMatchObject({ my_status: "approved", going: 2 });
    await a.api.sendMessage(joined.conversation_id!, "See you there", crypto.randomUUID());
    expect((await host.api.messages(joined.conversation_id!))[0]?.body).toBe("See you there");
    await expect(b.api.joinPlan(p.id)).rejects.toThrow(/full/);
    await a.api.leavePlan(p.id);
    expect(await a.api.messages(joined.conversation_id!)).toEqual([]);
    expect((await b.api.joinPlan(p.id)).my_status).toBe("approved");
    expect((await a.api.plan(p.id)).participants).toBeUndefined(); // strangers do not see who is going
  });
  it("never overbooks when two people join at the same moment", async () => {
    const p = await host.api.createPlan(plan({ title: "Last seat" }));
    const r = await Promise.allSettled([a.api.joinPlan(p.id), b.api.joinPlan(p.id)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });
  it("asks the host first when approval is on", async () => {
    const p = await host.api.createPlan(plan({ title: "By request", approval_required: true, max_participants: 4 }));
    expect((await a.api.joinPlan(p.id, "I know the route")).my_status).toBe("requested");
    await expect(a.api.respondToRequest(p.id, a.id, true)).rejects.toMatchObject({ code: "42501" });
    expect((await host.api.plan(p.id)).requests).toMatchObject([{ name: "Abe", note: "I know the route" }]);
    await host.api.respondToRequest(p.id, a.id, true);
    expect((await a.api.notifications())[0]?.type).toBe("plan_approved");
    await b.api.joinPlan(p.id);
    await host.api.respondToRequest(p.id, b.id, false);
    await expect(b.api.joinPlan(p.id)).rejects.toThrow(/already answered/);
  });
  it("tells guests about changes, reminders and cancellation", async () => {
    const p = await host.api.createPlan(plan({ title: "Moving target", max_participants: 5 }));
    await a.api.joinPlan(p.id);
    await host.api.updatePlan(p.id, { starts_at: inHours(1.5), ends_at: inHours(3) });
    sql("select private.maintenance(); select private.maintenance()");
    const mine = async () => (await a.api.notifications()).filter((n) => n.data.plan_id === p.id).map((n) => n.type);
    expect((await mine()).filter((t) => t === "plan_reminder")).toHaveLength(1);
    expect(await mine()).toContain("plan_updated");
    await host.api.cancelPlan(p.id, "Storm");
    expect((await a.api.notifications())[0]).toMatchObject({ type: "plan_cancelled", body: "Storm" });
    await expect(b.api.joinPlan(p.id)).rejects.toThrow(/over/);
  });
  it("invites, and keeps invite-only plans private", async () => {
    const p = await host.api.createPlan(plan({ title: "Just us", visibility: "invite" }));
    await expect(b.api.plan(p.id)).rejects.toMatchObject({ code: "P0404" });
    await b.api.publishVibe({ title: "Stretch", category: "wellness", slot: "hour" });
    expect((await host.api.inviteSuggestions(p.id)).map((x) => x.name)).toContain("Bix");
    await host.api.inviteToPlan(p.id, b.id);
    expect((await b.api.joinPlan(p.id)).my_status).toBe("approved");
  });
  it("shows in the local feed, and people can say they are interested", async () => {
    const p = await host.api.createPlan(plan({ title: "Feed me", max_participants: 9 }));
    expect((await a.api.feed()).some((i) => i.kind === "plan" && i.plan.id === p.id)).toBe(true);
    expect(await a.api.togglePlanInterest(p.id)).toBe(true);
    expect((await a.api.plan(p.id))).toMatchObject({ interested: 1, i_am_interested: true });
    expect(await a.api.togglePlanInterest(p.id)).toBe(false);
  });
});

describe("safety", () => {
  it("blocking cuts every line between two people", async () => {
    const home = ocean();
    const [a, b] = await Promise.all([person("Ash", home), person("Blu", north(home, 1))]);
    const chat = await connect(a, b);
    await Promise.all([a, b].map((u) => u.api.publishVibe({ title: "Karaoke", category: "night-out", slot: "hour" })));
    const p = await a.api.createPlan({ title: "Sing", category: "night-out", starts_at: inHours(3), ends_at: inHours(5), area_label: "Centre", approval_required: false });
    await b.api.joinPlan(p.id);
    await a.api.block(b.id);
    for (const [x, y] of [[a, b], [b, a]] as const) {
      expect(ids(await x.api.discover())).not.toContain(y.id);
      await expect(x.api.person(y.id)).rejects.toMatchObject({ code: "P0404" });
      await expect(x.api.sendSpark(y.id)).rejects.toThrow();
      await expect(x.api.sendMessage(chat, "hello?", crypto.randomUUID())).rejects.toThrow(/no longer/);
      expect(await x.api.conversation(chat)).toBeNull();
    }
    await expect(b.api.plan(p.id)).rejects.toMatchObject({ code: "P0404" });
    expect((await a.api.plan(p.id)).going).toBe(1);
    expect((await a.api.blocks()).map((x) => x.id)).toEqual([b.id]);
    await a.api.unblock(b.id);
    expect(ids(await a.api.discover())).toContain(b.id);
  });
  it("three separate reports hide a plan until a moderator decides", async () => {
    const home = ocean();
    const [host, x, y, z, mod] = await Promise.all([person("Odd", home), person("X", home), person("Y", home), person("Z", home), person("Mod", home)]);
    await admin.from("profiles").update({ role: "moderator" }).eq("id", mod.id).throwOnError();
    const p = await host.api.createPlan({ title: "Dodgy", category: "social", starts_at: inHours(3), ends_at: inHours(5), area_label: "Alley" });
    await x.api.report("plan", p.id, "unsafe", "Feels wrong"); await x.api.report("plan", p.id, "unsafe");
    await y.api.report("plan", p.id, "unsafe");
    expect((await z.api.plans()).plans.map((q) => q.id)).toContain(p.id);
    await z.api.report("plan", p.id, "spam");
    expect((await z.api.plans()).plans.map((q) => q.id)).not.toContain(p.id);
    const reports = (await mod.api.adminReports("open")).filter((r) => r.target_id === p.id);
    expect(reports).toHaveLength(3);
    expect(reports[0]).toMatchObject({ snapshot: { title: "Dodgy" }, content_state: "under_review", reported: { name: "Odd" } });
    await mod.api.adminResolve(reports[0]!.id, "dismiss");
    expect((await z.api.plans()).plans.map((q) => q.id)).toContain(p.id);
    expect((await mod.api.adminReports("open")).some((r) => r.target_id === p.id)).toBe(false);
  });
  it("suspending hides someone and locks them out, then lifts by itself", async () => {
    const home = ocean();
    const [bad, other, mod] = await Promise.all([person("Bad", home), person("Oth", home), person("Mod", home)]);
    await admin.from("profiles").update({ role: "moderator" }).eq("id", mod.id).throwOnError();
    await bad.api.publishVibe({ title: "Trouble", category: "social", slot: "hour" });
    await other.api.report("user", bad.id, "harassment");
    const r = (await mod.api.adminReports("open")).find((q) => q.target_id === bad.id)!;
    await mod.api.adminResolve(r.id, "suspend", "Cool off", 3);
    expect(ids(await other.api.discover())).toEqual([]);
    await expect(bad.api.publishVibe({ title: "Again", category: "social", slot: "hour" })).rejects.toThrow(/paused until/);
    sql(`update profiles set suspended_until = now() - interval '1 minute' where id = '${bad.id}'; select private.maintenance()`);
    await bad.api.publishVibe({ title: "Sorry", category: "social", slot: "hour" });
    await mod.api.adminModerate(bad.id, "ban");
    await expect(bad.api.discover()).rejects.toThrow(/closed/);
  });
});

describe("push queue", () => {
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
});
