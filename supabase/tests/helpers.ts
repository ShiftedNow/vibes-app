import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { createApi, type Api } from "../../packages/shared/src";

// Runs against the local Supabase stack (npm run db:start). Real sign-ins, real policies.
// Refuses anything that is not local, because it creates and deletes accounts.
export const env = JSON.parse(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] })) as
  { API_URL: string; ANON_KEY: string; SERVICE_ROLE_KEY: string; DB_URL: string };
if (!/127\.0\.0\.1|localhost/.test(env.API_URL)) throw new Error("Database tests only run against a local Supabase");

const options = { auth: { persistSession: false, autoRefreshToken: false } };
export const admin = createClient(env.API_URL, env.SERVICE_ROLE_KEY, options);
export const anon = () => createClient(env.API_URL, env.ANON_KEY, options);

export const PASSWORD = "Passw0rd-test";
export type TestUser = { id: string; name: string; email: string; db: SupabaseClient; api: Api };
const made: string[] = [];

/** A signed-in person. Each test file gets its own patch of ocean, so files never see each other. */
export const ocean = () => ({ lat: -50 + Math.random() * 40, lng: -30 + Math.random() * 25 });
export const north = (p: { lat: number; lng: number }, km: number) => ({ lat: p.lat + km / 111.2, lng: p.lng });

export async function account(): Promise<{ id: string; email: string; db: SupabaseClient }> {
  const email = `test-${randomUUID()}@example.test`, password = PASSWORD;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  made.push(data.user.id);
  const db = anon();
  const s = await db.auth.signInWithPassword({ email, password });
  if (s.error) throw s.error;
  return { id: data.user.id, email, db };
}
export async function person(name: string, at?: { lat: number; lng: number }, interests: string[] = []): Promise<TestUser> {
  const { id, email, db } = await account();
  const api = createApi(db);
  await api.saveProfile({ display_name: name, birthdate: "1995-04-02", interests });
  if (at) await api.setLocation(at);
  return { id, name, email, db, api };
}
export async function connect(a: TestUser, b: TestUser): Promise<string> {
  await admin.from("connections").insert({ user_a: a.id < b.id ? a.id : b.id, user_b: a.id < b.id ? b.id : a.id }).throwOnError();
  const { data: c } = await admin.from("conversations").insert({ kind: "direct", direct_key: [a.id, b.id].sort().join(":") }).select("id").single().throwOnError();
  await admin.from("conversation_participants").insert([{ conversation_id: c!.id, user_id: a.id }, { conversation_id: c!.id, user_id: b.id }]).throwOnError();
  return c!.id;
}
/** Run SQL as the database owner, for time travel and housekeeping. */
export const sql = (q: string) => execFileSync("psql", [env.DB_URL, "-v", "ON_ERROR_STOP=1", "-Atc", q], { encoding: "utf8" }).trim();
export const inHours = (h: number) => new Date(Date.now() + h * 3600_000).toISOString();
export const cleanUp = async () => { await Promise.all(made.map((id) => admin.auth.admin.deleteUser(id))); };
export const until = async <T>(fn: () => T | undefined | false | Promise<T | undefined | false>, ms = 8000): Promise<T> => {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error("Timed out waiting"); await new Promise((r) => setTimeout(r, 100)); }
};
/** Alerts to nearby people go out in the background, a moment later. Waits until none are left. */
export const settled = () => until(() => sql("select count(*) from private.jobs") === "0", 15_000);
