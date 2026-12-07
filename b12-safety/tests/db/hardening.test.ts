import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb, asUser, rejects } from "./harness";
import { loadFixtures, insert, individualSig, meeting, crewSig, U, CREW_A, CREW_B } from "./fixtures";

/** Security review fixes (migration 0007). */
describe("hardening: PIN attempts, inactive people, direct signature writes", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    await loadFixtures(db);
  });

  const attempt = async () =>
    (await db.query<{ allowed: boolean; attempts: number; locked_until: string | null }>(
      "select * from public.pin_attempt($1, 5, 15)", [U.empA1])).rows[0];

  it("pin_attempt counts every try and locks at 5; locked tries are refused", async () => {
    for (let i = 1; i <= 5; i++) {
      const r = await attempt();
      expect(r.allowed).toBe(true);
      expect(r.attempts).toBe(i);
      expect(r.locked_until === null).toBe(i < 5);
    }
    const r6 = await attempt();
    expect(r6.allowed).toBe(false);
    expect(r6.attempts).toBe(5);
  });

  it("an expired lock starts a fresh count", async () => {
    await db.exec(`update public.auth_pins set locked_until = now() - interval '1 minute' where profile_id = '${U.empA1}'`);
    const r = await attempt();
    expect(r.allowed).toBe(true);
    expect(r.attempts).toBe(1);
  });

  it("pin_attempt can't be called by app users (server only)", async () => {
    await asUser(db, U.empA1, () => rejects(db.query("select * from public.pin_attempt($1)", [U.empA1]), /permission denied/));
    await asUser(db, null, () => rejects(db.query("select * from public.pin_attempt($1)", [U.empA1]), /permission denied/));
  });

  it("individual signature: crew/foreman/jobsite always come from the profile, not the device", async () => {
    const s = individualSig(U.empA2, [1, 0, 2], { crew_id: CREW_B, foreman_id: U.foremanB });
    const r = await asUser(db, U.empA2, () => insert(db, "signatures", s));
    const row = r.rows[0] as { crew_id: string; foreman_id: string };
    expect(row.crew_id).toBe(CREW_A);
    expect(row.foreman_id).toBe(U.foremanA);
  });

  it("direct API write: image must exist at the server's path, hash unique, time recent, no crew_pin", async () => {
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA1, [1, 0, 2], { no_file: true })), /signature_image_missing/));
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA1, [1, 0, 2], { signature_path: "2026/12/someone-else.png" })), /signature_image_missing/));
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA1, [1, 0, 2], { signed_at: "2025-01-01T00:00:00Z" })), /signed_at_out_of_range/));
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA1, [1, 0, 2], { identity_method: "crew_pin" })), /crew_pin_not_enabled/));
    const first = individualSig(U.empA1, [1, 0, 2]);
    await asUser(db, U.empA1, () => insert(db, "signatures", first));
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA1, [1, 0, 2], { signature_sha256: first.signature_sha256 })), /duplicate_signature_image/));
  });

  it("crew mode: a worker from another crew can't be signed in", async () => {
    const m = meeting(CREW_A, U.foremanA);
    await asUser(db, U.foremanA, () => insert(db, "meetings", m));
    await asUser(db, U.foremanA, () => rejects(insert(db, "signatures", crewSig(m.id, { employee_id: U.empB1 })), /not_on_crew/));
    await asUser(db, U.foremanA, () => insert(db, "signatures", crewSig(m.id, { employee_id: U.empA2 })));
  });

  it("deactivated foreman loses crew access; deactivated worker can't sign or report", async () => {
    await db.exec(`update public.profiles set active = false where id in ('${U.foremanB}', '${U.empB1}')`);
    const seen = await asUser(db, U.foremanB, () => db.query("select id from public.profiles where crew_id = $1 and id <> $2", [CREW_B, U.foremanB]));
    expect(seen.rows.length).toBe(0);
    await asUser(db, U.foremanB, () => rejects(insert(db, "meetings", meeting(CREW_B, U.foremanB)), /row-level security/));
    await asUser(db, U.empB1, () => rejects(insert(db, "signatures", individualSig(U.empB1, [1, 0, 2])), /row-level security/));
    await asUser(db, U.empB1, () => rejects(insert(db, "hazard_reports", { reporter_id: U.empB1, note: "loose rail", status: "new" }), /row-level security/));
    await asUser(db, U.empB1, () => rejects(db.query("update public.profiles set preferred_language = 'en' where id = $1 returning id", [U.empB1]).then((r) => { if (!r.rows.length) throw new Error("row-level security: no rows"); }), /row-level security/));
  });

  it("demoted foreman (role = employee) loses crew access even if still listed on the crew", async () => {
    await db.exec(`update public.profiles set role = 'employee' where id = '${U.foremanA}'`);
    const seen = await asUser(db, U.foremanA, () => db.query("select id from public.profiles where crew_id = $1 and id <> $2", [CREW_A, U.foremanA]));
    expect(seen.rows.length).toBe(0);
    await db.exec(`update public.profiles set role = 'foreman' where id = '${U.foremanA}'`);
  });
});
