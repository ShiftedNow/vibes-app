// Points both apps at the local Supabase started by "npm run db:start".
import { execFileSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { networkInterfaces } from "node:os";

const s = JSON.parse(execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], shell: process.platform === "win32" }));
// A phone cannot reach "localhost" on this computer, so the mobile app gets the network address.
const lan = Object.values(networkInterfaces()).flat().find((n) => n?.family === "IPv4" && !n.internal && !/^172\./.test(n.address))?.address ?? "127.0.0.1";
const write = (file, text) => {
  if (existsSync(file) && !process.argv.includes("--force")) return console.log(`${file} already exists. Add --force to replace it.`);
  writeFileSync(file, text); console.log(`Wrote ${file}`);
};
write("apps/web/.env.local", `NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}\nNEXT_PUBLIC_SUPABASE_ANON_KEY=${s.ANON_KEY}\nNEXT_PUBLIC_SITE_URL=http://localhost:3000\n`);
write("apps/mobile/.env.local", `EXPO_PUBLIC_SUPABASE_URL=${s.API_URL.replace("127.0.0.1", lan)}\nEXPO_PUBLIC_SUPABASE_ANON_KEY=${s.ANON_KEY}\nEXPO_PUBLIC_SITE_URL=http://${lan}:3000\n`);
