// After `docker compose up`: wait for the local DB, load supabase/setup.sql once, write .env.local if missing.
// Local development / E2E only.
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const compose = ["compose", "-f", "local/docker-compose.yml"];
// --single-transaction: if anything fails, nothing is half-loaded.
const psql = (sql) => execFileSync("docker", [...compose, "exec", "-T", "db", "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "--single-transaction", "-Atq", ...(sql ? ["-c", sql] : [])], { input: sql ? undefined : fs.readFileSync("supabase/setup.sql"), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] });

// Ready = Auth has created auth.users AND Storage has finished its own migrations (storage.objects + policies helpers).
for (let i = 0; ; i++) {
  try {
    const ok = psql("select (to_regclass('auth.users') is not null) and (to_regclass('storage.objects') is not null) and exists (select 1 from pg_proc where proname = 'foldername')").trim();
    const status = await fetch("http://localhost:54321/storage/v1/status").then((r) => r.ok).catch(() => false);
    if (ok === "t" && status) break;
  } catch { /* db still starting */ }
  if (i > 90) throw new Error("local Supabase not ready after 90 s (docker compose -f local/docker-compose.yml logs)");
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
    "CRON_SECRET=local-cron-secret-not-for-production",
    "AUTH_EMAIL_DOMAIN=phone.b12safety.invalid",
    "",
  ].join("\n"));
  console.log("✓ wrote .env.local (local stack)");
}
console.log("Next: npm run content:load && npm run seed:demo && npm run dev");
