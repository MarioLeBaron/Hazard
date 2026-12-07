import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb, asUser, rejects } from "./harness";
import { loadFixtures, insert, individualSig, meeting, crewSig, U, CREW_A, CREW_B, TALK } from "./fixtures";

const count = async (db: PGlite, sql: string) => (await db.query<{ n: number }>(`select count(*)::int as n from (${sql}) x`)).rows[0].n;

describe("row level security", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    await loadFixtures(db);
    // one individual signature per employee + one crew meeting per crew
    for (const e of [U.empA1, U.empA2, U.empB1]) await insert(db, "signatures", individualSig(e, [1, 0, 2]));
    for (const [crew, f, e] of [[CREW_A, U.foremanA, U.empA1], [CREW_B, U.foremanB, U.empB1]]) {
      const m = meeting(crew, f);
      await insert(db, "meetings", m);
      await insert(db, "signatures", crewSig(m.id, { employee_id: e }));
    }
  });

  it("employee sees only their own signatures", async () => {
    await asUser(db, U.empA1, async () => {
      expect(await count(db, "select * from public.signatures")).toBe(2);
      expect(await count(db, `select * from public.signatures where employee_id <> '${U.empA1}'`)).toBe(0);
    });
  });

  it("foreman sees their crew's signatures, not another crew's", async () => {
    await asUser(db, U.foremanA, async () => {
      expect(await count(db, `select * from public.signatures where crew_id = '${CREW_B}'`)).toBe(0);
      expect(await count(db, `select * from public.signatures where crew_id = '${CREW_A}'`)).toBe(3);
      expect(await count(db, `select * from public.profiles where crew_id = '${CREW_B}'`)).toBe(0);
      expect(await count(db, `select * from public.meetings where crew_id = '${CREW_B}'`)).toBe(0);
    });
  });

  it("admin sees everything", async () => {
    await asUser(db, U.admin, async () => {
      expect(await count(db, "select * from public.signatures")).toBe(5);
      expect(await count(db, "select * from public.profiles")).toBe(6);
    });
  });

  it("nobody but the server can read PIN hashes", async () => {
    for (const u of [U.empA1, U.foremanA, U.admin]) {
      await asUser(db, u, () => rejects(db.query("select * from public.auth_pins"), /permission denied/));
    }
  });

  it("anonymous users see nothing", async () => {
    await asUser(db, null, () => rejects(db.query("select * from public.signatures"), /permission denied/));
  });

  it("employee can't sign for someone else", async () => {
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA2, [1, 0, 2])), /row-level security/));
  });

  it("employee can't create a crew meeting; foreman can't run one for a crew they don't lead", async () => {
    await asUser(db, U.empA1, () => rejects(insert(db, "meetings", meeting(CREW_A, U.empA1)), /row-level security/));
    await asUser(db, U.foremanA, () => rejects(insert(db, "meetings", meeting(CREW_B, U.foremanA)), /row-level security/));
  });

  it("foreman can't add signatures to another crew's meeting", async () => {
    const mB = (await db.query<{ id: string }>(`select id from public.meetings where crew_id = '${CREW_B}'`)).rows[0].id;
    await asUser(db, U.foremanA, () => rejects(insert(db, "signatures", crewSig(mB, { guest_name: "Sneaky" })), /row-level security/));
  });

  it("employee can change their language but not their role or crew", async () => {
    await asUser(db, U.empA1, async () => {
      await db.query(`update public.profiles set preferred_language = 'es' where id = $1`, [U.empA1]);
      await rejects(db.query(`update public.profiles set role = 'admin' where id = $1`, [U.empA1]), /only preferred_language/);
      await rejects(db.query(`update public.profiles set crew_id = $2 where id = $1`, [U.empA1, CREW_B]), /only preferred_language/);
      // other people's rows aren't even visible to update
      const r = await db.query(`update public.profiles set preferred_language = 'es' where id = $1 returning id`, [U.empA2]);
      expect(r.rows.length).toBe(0);
    });
  });

  it("employees only see a week's talk after the Safety Manager sends it", async () => {
    await insert(db, "talk_assignments", { week_start: "2027-01-11", talk_id: TALK, source: "auto" });
    await asUser(db, U.empA1, async () => {
      expect(await count(db, "select * from public.talk_assignments where week_start = '2027-01-11'")).toBe(0);
    });
    await asUser(db, U.foremanA, async () => {
      expect(await count(db, "select * from public.talk_assignments where week_start = '2027-01-11'")).toBe(1);
    });
    await asUser(db, U.empA1, () =>
      rejects(insert(db, "weekly_releases", { week_start: "2027-01-11", sent_by: U.empA1 }), /row-level security/));
    await asUser(db, U.admin, () => insert(db, "weekly_releases", { week_start: "2027-01-11", sent_by: U.admin }));
    await asUser(db, U.empA1, async () => {
      expect(await count(db, "select * from public.talk_assignments where week_start = '2027-01-11'")).toBe(1);
    });
  });

  it("per-crew override beats the company-wide talk", async () => {
    const t2 = "00000000-0000-0000-0000-00000000aa02";
    await db.exec(`insert into public.talks (id, number, slug, category) values ('${t2}', 37, 'stilts-safety', 'Access')`);
    await insert(db, "talk_assignments", { week_start: "2027-01-11", crew_id: CREW_B, talk_id: t2, source: "override", reason: "Crew B on stilts" });
    const eff = async (crew: string) =>
      (await db.query<{ t: string }>(`select public.effective_talk('2027-01-11', $1) as t`, [crew])).rows[0].t;
    expect(await eff(CREW_A)).toBe(TALK);
    expect(await eff(CREW_B)).toBe(t2);
    await rejects(insert(db, "talk_assignments", { week_start: "2027-01-11", crew_id: CREW_B, talk_id: t2, source: "override" }), /check constraint/);
  });
});
