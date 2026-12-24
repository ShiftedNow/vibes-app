// Builds the app for a browser and serves it on port 8081, connected to the local Supabase. For tests and a quick look.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";

const shell = process.platform === "win32", root = join(import.meta.dirname, ".."), dist = join(root, "dist-web");
if (!process.argv.includes("--no-build")) {
  const s = JSON.parse(execFileSync("npx", ["supabase", "status", "-o", "json"], { cwd: join(root, "../.."), encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], shell }));
  const env = { ...process.env, EXPO_PUBLIC_SUPABASE_URL: s.API_URL, EXPO_PUBLIC_SUPABASE_ANON_KEY: s.ANON_KEY, EXPO_PUBLIC_SITE_URL: "http://localhost:3000" };
  const r = spawnSync("npx", ["expo", "export", "--platform", "web", "--output-dir", "dist-web", "--clear"], { cwd: root, env, stdio: "inherit", shell });
  if (r.status) process.exit(r.status);
}
const types = { ".js": "text/javascript", ".html": "text/html", ".css": "text/css", ".ttf": "font/ttf", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json" };
createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)), file = join(dist, path);
  const found = file.startsWith(dist) && extname(file) && existsSync(file) ? file : join(dist, "index.html");
  res.writeHead(200, { "Content-Type": types[extname(found)] ?? "application/octet-stream" }).end(readFileSync(found));
}).listen(8081, "127.0.0.1", () => console.log("App preview on http://localhost:8081"));
