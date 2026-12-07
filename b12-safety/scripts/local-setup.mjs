// After `docker compose up`: wait for the local DB, load supabase/setup.sql once, write .env.local if missing.
// Local development / E2E only.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const compose = ["compose", "-f", "local/docker-compose.yml"];
const psql = (sql) => execFileSync("docker", [...compose, "exec", "-T", "db", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-Atq", ...(sql ? ["-c", sql] : [])], { input: sql ? undefined : fs.readFileSync("supabase/setup.sql"), encoding: "utf8" });

for (let i = 0; ; i++) {
  try {
    if (psql("select count(*) from storage.migrations").trim() !== "") break;
  } catch {
    if (i > 60) throw new Error("local db/storage not ready after 60 s");
  }
  await new Promise((r) => setTimeout(r, 1000));
}
const has = psql("select to_regclass('public.signatures') is not null").trim();
if (has === "t") console.log("✓ schema already loaded");
else { psql(); console.log("✓ loaded supabase/setup.sql"); }

if (!fs.existsSync(".env.local")) {
  const env = Object.fromEntries(fs.readFileSync("local/local.env", "utf8").trim().split("\n").map((l) => l.split(/=(.*)/s).slice(0, 2)));
  fs.writeFileSync(".env.local", [
    "NEXT_PUBLIC_SUPABASE_URL=http://localhost:54321",
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${env.ANON_KEY}`,
    `SUPABASE_SERVICE_ROLE_KEY=${env.SERVICE_ROLE_KEY}`,
    "SETUP_TOKEN=local-setup-token-123",
    "AUTH_EMAIL_DOMAIN=phone.b12safety.invalid",
    "",
  ].join("\n"));
  console.log("✓ wrote .env.local (local stack)");
}
console.log("Next: npm run content:load && npm run seed:demo && npm run dev");
