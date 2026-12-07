import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";

export const U = {
  admin: "00000000-0000-0000-0000-0000000000a1",
  foremanA: "00000000-0000-0000-0000-0000000000f1",
  foremanB: "00000000-0000-0000-0000-0000000000f2",
  empA1: "00000000-0000-0000-0000-0000000000e1",
  empA2: "00000000-0000-0000-0000-0000000000e2",
  empB1: "00000000-0000-0000-0000-0000000000e3",
};
export const CREW_A = "00000000-0000-0000-0000-00000000c0a0";
export const CREW_B = "00000000-0000-0000-0000-00000000c0b0";
export const SITE_1 = "00000000-0000-0000-0000-0000000051e1";
export const TALK = "00000000-0000-0000-0000-00000000aa01";
export const TV = "00000000-0000-0000-0000-00000000bb01"; // quiz_key {1,0,2}
export const SHA = "a".repeat(64);

/** Small, deterministic dataset. Runs as superuser. */
export async function loadFixtures(db: PGlite): Promise<void> {
  const people: [string, string, string, string, string | null][] = [
    [U.admin, "Ana Admin", "+15550000100", "admin", null],
    [U.foremanA, "Frank ForemanA", "+15550000101", "foreman", CREW_A],
    [U.foremanB, "Fina ForemanB", "+15550000102", "foreman", CREW_B],
    [U.empA1, "Eli A1", "+15550000201", "employee", CREW_A],
    [U.empA2, "Eva A2", "+15550000202", "employee", CREW_A],
    [U.empB1, "Beto B1", "+15550000203", "employee", CREW_B],
  ];
  await db.exec(`insert into public.jobsites (id, name) values ('${SITE_1}', 'Site 1');`);
  for (const [id] of people) await db.exec(`insert into auth.users (id) values ('${id}');`);
  for (const [id, name, phone, role] of people) {
    await db.exec(`insert into public.profiles (id, full_name, phone, role) values ('${id}', '${name}', '${phone}', '${role}');`);
  }
  await db.exec(`
    insert into public.crews (id, name, foreman_id, default_jobsite_id) values
      ('${CREW_A}', 'Crew A', '${U.foremanA}', '${SITE_1}'),
      ('${CREW_B}', 'Crew B', '${U.foremanB}', '${SITE_1}');
  `);
  for (const [id, , , , crew] of people) {
    if (crew) await db.exec(`update public.profiles set crew_id = '${crew}' where id = '${id}';`);
  }
  await db.exec(`
    insert into public.auth_pins (profile_id, pin_hash) values ('${U.empA1}', '$2a$10$fakehashfakehashfakehash');
    insert into public.talks (id, number, slug, category) values ('${TALK}', 1, 'iipp-reporting-injuries', 'Program');
    insert into public.talk_versions (id, talk_id, version, content, quiz_key)
      values ('${TV}', '${TALK}', 1, '{"en":{},"es":{}}', '{1,0,2}');
    update public.talks set current_version_id = '${TV}' where id = '${TALK}';
  `);
}

let n = 0;
export const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`;

/** A path like the server writes (YYYY/MM/<id>.png), a unique image hash, and a recent time. */
const sigFile = (id: string) => {
  const d = new Date();
  return {
    signature_path: `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${id}.png`,
    signature_sha256: randomUUID().replace(/-/g, "") + randomUUID().replace(/-/g, ""),
    signed_at: new Date(d.getTime() - 60_000).toISOString(),
  };
};

export function individualSig(employee: string, answers: number[] | null, extra: Record<string, unknown> = {}) {
  const id = uuid();
  return {
    id, mode: "individual", employee_id: employee, talk_version_id: TV, language: "en",
    quiz_answers: answers, ...sigFile(id), identity_method: "pin_session", ...extra,
  };
}

/** INSERT helper using parameters. arrays -> postgres arrays. */
export async function insert(db: PGlite, table: string, row: Record<string, unknown>) {
  // The real server stores the PNG first; mimic that (as superuser, then back to the caller's role).
  if (table === "signatures" && typeof row.signature_path === "string" && !row.no_file) {
    const who = (await db.query<{ r: string }>("select current_user as r")).rows[0].r;
    await db.exec("reset role");
    await db.query("insert into storage.objects (bucket_id, name) values ('signatures', $1)", [row.signature_path]);
    await db.exec(`set role ${who}`);
  }
  if ("no_file" in row) { row = { ...row }; delete row.no_file; }
  const cols = Object.keys(row);
  const vals = cols.map((_, i) => `$${i + 1}`);
  return db.query(`insert into public.${table} (${cols.join(",")}) values (${vals.join(",")}) returning *`, Object.values(row));
}

export function meeting(crew: string, foreman: string, extra: Record<string, unknown> = {}) {
  return {
    id: uuid(), talk_version_id: TV, crew_id: crew, jobsite_id: SITE_1, foreman_id: foreman, language: "es",
    started_at: "2027-01-05T14:00:00Z", ended_at: "2027-01-05T14:15:00Z", ...extra,
  };
}
export function crewSig(meetingId: string, person: { employee_id?: string; guest_name?: string }, extra: Record<string, unknown> = {}) {
  const id = uuid();
  return {
    id, mode: "crew", meeting_id: meetingId, talk_version_id: TV, language: "es",
    ...sigFile(id), identity_method: person.guest_name ? "guest" : "crew_name_tap", ...person, ...extra,
  };
}
