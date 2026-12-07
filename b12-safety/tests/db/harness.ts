import { PGlite } from "@electric-sql/pglite";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const migrationsDir = path.join(root, "supabase/migrations");

/** Fresh in-memory Postgres with Supabase stubs + all migrations applied. */
export async function freshDb(): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(fs.readFileSync(path.join(__dirname, "supabase-stub.sql"), "utf8"));
  for (const f of fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(fs.readFileSync(path.join(migrationsDir, f), "utf8"));
  }
  await db.exec("grant all on all tables in schema public to service_role;");
  return db;
}

/** Run fn as a logged-in user (role authenticated, auth.uid() = uid), then reset to superuser. */
export async function asUser<T>(db: PGlite, uid: string | null, fn: () => Promise<T>): Promise<T> {
  if (uid) {
    await db.exec(`set request.jwt.claim.sub = '${uid}'; set role authenticated;`);
  } else {
    await db.exec(`set request.jwt.claim.sub = ''; set role anon;`);
  }
  try {
    return await fn();
  } finally {
    await db.exec(`reset role; set request.jwt.claim.sub = '';`);
  }
}

/** Expect a promise to reject with a message matching re. */
export async function rejects(p: Promise<unknown>, re: RegExp): Promise<void> {
  try {
    await p;
  } catch (e) {
    const msg = (e as Error).message;
    if (!re.test(msg)) throw new Error(`Rejected with "${msg}", expected ${re}`);
    return;
  }
  throw new Error(`Expected rejection matching ${re}, but it succeeded`);
}
