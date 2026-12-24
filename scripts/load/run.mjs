// Load test against the LOCAL database. Fills it with made-up people, then calls the app's own functions as many people at once.
//   node scripts/load/run.mjs --fill --people 1000000    (about 10 minutes, needs about 15 GB; wipe it afterwards with "npm run db:reset")
//   node scripts/load/run.mjs                            measure again
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const has = (f) => process.argv.includes(`--${f}`), num = (f, d) => (has(f) ? Number(process.argv[process.argv.indexOf(`--${f}`) + 1]) : d);
const s = JSON.parse(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
if (!["127.0.0.1", "localhost"].includes(new URL(s.API_URL).hostname)) { console.error("Load tests only run against a local database. Nothing was changed."); process.exit(1); }
const DB = execFileSync("docker", ["ps", "--filter", "name=supabase_db_", "--format", "{{.Names}}"], { encoding: "utf8" }).trim().split("\n")[0];
const run = (cmd, input) => execFileSync("docker", ["exec", "-i", DB, ...cmd], { encoding: "utf8", input, stdio: ["pipe", "pipe", "inherit"], maxBuffer: 1 << 28 });
const psql = (sql, ...a) => run(["psql", "-U", "supabase_admin", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-At", ...a], sql);

if (has("fill")) { console.log("Filling the database…"); psql(readFileSync(new URL("./data.sql", import.meta.url), "utf8"), "-v", `people=${num("people", 1_000_000)}`); }
const people = Number(psql("select count(*) from auth.users where email like 'load-%'"));
if (!people) { console.error("No load-test people yet. Run with --fill first."); process.exit(1); }

const everyone = `\\set i random(1, ${people})\n`;
// People within 3 km of the middle of the big city: the busiest place there is.
psql(`create schema if not exists load; drop table if exists load.busy; create table load.busy as select row_number() over () as n, substr(u.email, 6, length(u.email) - 15)::bigint as i
  from (select user_id from public.user_locations where extensions.st_dwithin(geog, extensions.st_makepoint(-0.0785, 51.5245)::extensions.geography, 3000) limit 5000) l join auth.users u on u.id = l.user_id
  where u.email like 'load-%'; create unique index on load.busy (n); analyze load.busy; grant usage on schema load to public; grant select on load.busy to public;`);
const busy = `\\set n random(1, ${psql("select count(*) from load.busy").trim()})\nselect i from load.busy where n = :n \\gset\n`;
const as = "select set_config('request.jwt.claims', json_build_object('sub', md5('load-' || :i)::uuid, 'role', 'authenticated')::text, true);\nset local role authenticated;\n";
const chat = `select cp.conversation_id as c from public.conversation_participants cp where cp.user_id = md5('load-' || :i)::uuid limit 1 \\gset\n`;
const someone = `\\set i 2 * random(1, ${Math.floor(people / 2)})\n`; // even numbers have chats

const TESTS = [
  ["Discover, anywhere", everyone, "select public.discover_people();"],
  ["Discover, busiest area", busy, "select public.discover_people();"],
  ["Discover one category, busiest area", busy, "select public.discover_people(p_category => 'play');"],
  ["Vibe counts, busiest area", busy, "select public.nearby_pulse();"],
  ["Publish a vibe, busiest area", busy, "select public.publish_vibe('Slow coffee', 'food-drink', 'tonight', 'Europe/London');"],
  ["Browse plans, busiest area", busy, "select public.browse_plans();"],
  ["Local feed, busiest area", busy, "select public.local_feed();"],
  ["Open a profile", busy, "select public.get_person(md5('load-' || :o)::uuid);", `\\set m random(1, 1000)\nselect i as o from load.busy where i % 3 = 0 and n >= :m order by n limit 1 \\gset\n`],
  ["Chat list", someone, "select public.my_conversations();"],
  ["Unread counts", everyone, "select public.unread_counts();"],
  ["Send a message", someone, "select public.send_message(':c', 'Load test');", chat],
  ["Mark a chat read", someone, "select public.mark_conversation_read(':c');", chat],
  ["Say I am online", everyone, "select public.touch_presence();"],
];
const seconds = num("seconds", 5), clients = num("clients", 16), only = process.argv.includes("--only") ? process.argv[process.argv.indexOf("--only") + 1] : "";
console.log(`${people.toLocaleString("en")} people, ${clients} at once, ${seconds} s each\n${"".padEnd(38)}${"per second".padStart(12)}${"typical ms".padStart(12)}${"slowest 5% ms".padStart(15)}`);
for (const [name, pick, call, before = ""] of TESTS) {
  if (!name.includes(only)) continue;
  try {
    run(["sh", "-c", "rm -f /tmp/lt.*; cat > /tmp/lt.sql"], `${pick}${before}begin;\n${as}${call}\nrollback;\n`);
    const from = Date.now();
    run(["sh", "-c", `cd /tmp && pgbench -U supabase_admin -d postgres -n -f lt.sql -c ${clients} -j 4 -T ${seconds} -l --log-prefix=lt --max-tries=1 >/tmp/lt.out 2>&1 || (tail -3 /tmp/lt.out; true)`]);
    const took = (Date.now() - from) / 1000;
    const ms = run(["sh", "-c", "cat /tmp/lt.[0-9]*"]).trim().split("\n").filter(Boolean).map((l) => Number(l.split(" ")[2]) / 1000).sort((a, b) => a - b);
    const at = (q) => ms[Math.min(ms.length - 1, Math.floor(ms.length * q))]?.toFixed(ms.length && ms[0] < 10 ? 1 : 0) ?? "failed";
    console.log(`${name.padEnd(38)}${(ms.length / took).toFixed(ms.length / took < 10 ? 1 : 0).padStart(12)}${at(0.5).padStart(12)}${at(0.95).padStart(15)}`);
  } catch (e) { console.log(`${name.padEnd(38)} failed: ${String(e.message).slice(0, 120)}`); }
}
