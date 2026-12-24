// Fills a LOCAL database with clearly labelled demo people, vibes, plans and chats.
// Every profile it makes has is_demo = true, which shows a "Demo" tag in both apps.
import { createClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";

const s = JSON.parse(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], shell: process.platform === "win32" }));
if (!["127.0.0.1", "localhost"].includes(new URL(s.API_URL).hostname)) { console.error("Demo people are only for a local database. Nothing was changed."); process.exit(1); }

const arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const LAT = arg("lat", 51.5245), LNG = arg("lng", -0.0785); // Shoreditch, London
const PASSWORD = "vibes-demo-1", opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(s.API_URL, s.SERVICE_ROLE_KEY, opts);
const ok = async (p) => { const { data, error } = await p; if (error) throw new Error(error.message); return data; };

const PEOPLE = [
  // key, name, born, km north, km east, interests, bio, prompt question, prompt answer
  ["you", "Alex", "1997-03-14", 0, 0, ["coffee", "startups", "hiking", "live-music", "photography"], "New-ish to the area and trying to say yes more often.", "I am always up for...", "a walk that turns into dinner."],
  ["maya", "Maya", "1998-07-02", 0.7, 0.4, ["coffee", "photography", "art", "books"], "Film cameras, long walks, strong coffee.", "My ideal spontaneous evening is...", "a gallery that stays open late, then noodles."],
  ["leo", "Leo", "1994-11-20", -0.9, 0.8, ["startups", "technology", "coffee", "running"], "Building small software for small shops.", "Something I could talk about for hours...", "why good tools feel invisible."],
  ["zara", "Zara", "1996-01-09", 1.2, -0.6, ["live-music", "dancing", "street-food"], "I know which venues have good sound.", "You will get on with me if...", "you dance before the floor is full."],
  ["sam", "Sam", "1992-05-30", 0.4, -1.3, ["hiking", "climbing", "nature", "coffee"], "Weekday desk, weekend hills.", "One thing I want to try this year...", "sleeping under the stars without a tent."],
  ["noor", "Noor", "2000-09-17", -1.4, -0.5, ["board-games", "films", "philosophy"], "Will bring snacks and strong opinions about rules.", "Teach me about...", "anything you are quietly obsessed with."],
  ["kai", "Kai", "1995-12-03", 1.8, 0.9, ["cycling", "photography", "backpacking"], "Slow travel, fast bike.", "The best place in this city is...", "the canal at seven in the morning."],
  ["isha", "Isha", "1993-02-25", -0.5, 1.9, ["yoga", "running", "meeting-people", "cooking"], "Early riser, looking for a running crew.", "A small thing that makes my day...", "a stranger's dog saying hello."],
  ["theo", "Theo", "1990-08-11", 2.1, -1.1, ["startups", "investing", "books", "wine"], "Ex-founder, happy to talk through ideas.", "Something I could talk about for hours...", "the first ten customers."],
];
const VIBES = [
  ["you", "Coffee & conversation", "food-drink", "tonight", "Somewhere with good chairs"],
  ["maya", "Coffee & conversation", "food-drink", "tonight", "Found a tiny place with a record player"],
  ["maya", "Photo walk", "learn-create", "weekend", "Old warehouses, golden hour"],
  ["leo", "Startup & business ideas", "ideas", "hour", "Whiteboard and an open mind"],
  ["zara", "Let's go out", "night-out", "tonight", "Live band at nine, two spare tickets"],
  ["sam", "Want to explore", "adventure", "weekend", "Train out of town, boots on"],
  ["noor", "Board games", "play", "tomorrow", "Beginners very welcome"],
  ["kai", "Sunrise ride", "adventure", "tomorrow", "Easy pace, coffee after"],
  ["isha", "Fitness & workout", "wellness", "hour", "5 km loop, chatting speed"],
  ["theo", "Deep conversations", "deep-talk", "tonight", "Bad wine, good questions"],
];
const at = (days, h, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); if (d < new Date()) d.setTime(Date.now() + 90 * 60_000); return d; };
const toSaturday = (6 - new Date().getDay() + 7) % 7 || 7;
const PLANS = [
  ["zara", "Live music in a basement", "night-out", at(0, 20, 30), 3, "Dalston", 6, false, "By the red door", "Three small bands, no queue if we arrive together."],
  ["leo", "Startup breakfast", "ideas", at(1, 9), 2, "Old Street", 8, true, "Long table at the back", "Bring one problem you are stuck on. We go round the table."],
  ["sam", "Day walk out of the city", "adventure", at(toSaturday, 9, 30), 7, "Epping Forest", 10, true, "Station ticket hall", "About 14 km, flat, with a pub at the end."],
  ["noor", "Board game evening", "play", at(1, 18, 30), 4, "Hackney", 7, false, "Upstairs room", "Short games first, then something big."],
];

console.log("Removing earlier demo people...");
const old = await ok(admin.from("profiles").select("id").eq("is_demo", true));
for (const p of old) await ok(admin.auth.admin.deleteUser(p.id));

const users = {};
for (const [key, name, birthdate, north, east, interests, bio, question, answer] of PEOPLE) {
  const email = `${key}@demo.vibes.test`;
  const { user } = await ok(admin.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true }));
  const db = createClient(s.API_URL, s.ANON_KEY, opts);
  await ok(db.auth.signInWithPassword({ email, password: PASSWORD }));
  await ok(db.rpc("save_my_profile", { p: { display_name: name, birthdate, bio, interests, city: "London", prompts: [{ question, answer }] } }));
  await ok(db.rpc("set_my_location", { p_lat: LAT + north / 111.2, p_lng: LNG + east / (111.3 * Math.cos((LAT * Math.PI) / 180)), p_area_label: key === "you" ? "Shoreditch" : null, p_tz: "Europe/London" }));
  await ok(admin.from("profiles").update({ is_demo: true, ...(key === "you" ? { role: "admin" } : {}) }).eq("id", user.id));
  users[key] = { id: user.id, db };
}
const presets = await ok(admin.from("vibe_presets").select("id,name"));
for (const [who, title, category, slot, description] of VIBES)
  await ok(users[who].db.rpc("publish_vibe", { p_title: title, p_category: category, p_slot: slot, p_tz: "Europe/London", p_description: description, p_preset_id: presets.find((p) => p.name === title)?.id ?? null }));

const plans = [];
for (const [who, title, category, start, hours, area, max, approval, point, description] of PLANS)
  plans.push(await ok(users[who].db.rpc("create_plan", { p_title: title, p_category: category, p_starts_at: start.toISOString(), p_ends_at: new Date(+start + hours * 3600_000).toISOString(), p_area_label: area, p_description: description, p_max: max, p_approval: approval, p_meeting_point: point })));
await ok(users.maya.db.rpc("join_plan", { p_plan: plans[0].id }));
await ok(users.kai.db.rpc("join_plan", { p_plan: plans[3].id }));

// One finished introduction with a chat, and one spark waiting for you
const spark = await ok(users.you.db.rpc("send_spark", { p_to: users.leo.id, p_message: "What are you building at the moment?" }));
const { conversation_id } = await ok(users.leo.db.rpc("respond_spark", { p_spark: spark.spark_id, p_accept: true }));
for (const [who, body] of [["leo", "A booking tool for a barber on my street. It has exactly one user."], ["you", "That is the best number of users to start with."], ["leo", "Coming to the breakfast tomorrow? I could use your opinion."]])
  await ok(users[who].db.rpc("send_message", { p_conversation: conversation_id, p_body: body }));
await ok(users.maya.db.rpc("send_spark", { p_to: users.you.id, p_message: "Record player, corner table, two good chairs. In?" }));

console.log(`\nDone: ${PEOPLE.length} demo people around ${LAT}, ${LNG}.\nSign in as you@demo.vibes.test (also an admin) or maya@demo.vibes.test, leo@..., zara@...\nPassword for all of them: ${PASSWORD}`);
