import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb, asUser, rejects } from "./harness";
import { loadFixtures, insert, individualSig, meeting, crewSig, U, CREW_A } from "./fixtures";

// Answer key for fixture talk version = {1,0,2}
describe("quiz gating is enforced by the database", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    await loadFixtures(db);
  });

  it("rejects an individual signature with 2/3", async () => {
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA1, [1, 0, 0])), /quiz_not_passed: score 2\/3/));
  });

  it("rejects an individual signature with no quiz answers", async () => {
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA1, null)), /quiz_required/));
    await asUser(db, U.empA1, () => rejects(insert(db, "signatures", individualSig(U.empA1, [1, 0]), ), /quiz_required/));
  });

  it("accepts 3/3 and stores the score the SERVER computed (client value ignored)", async () => {
    const s = individualSig(U.empA1, [1, 0, 2], { quiz_score: 0, quiz_attempts: 2 });
    const r = await asUser(db, U.empA1, () => insert(db, "signatures", s));
    expect((r.rows[0] as { quiz_score: number }).quiz_score).toBe(3);
    expect((r.rows[0] as { quiz_attempts: number }).quiz_attempts).toBe(2);
  });

  it("crew mode has no quiz (D4): answers are rejected, score stays null", async () => {
    const m = meeting(CREW_A, U.foremanA);
    await asUser(db, U.foremanA, () => insert(db, "meetings", m));
    await asUser(db, U.foremanA, () =>
      rejects(insert(db, "signatures", crewSig(m.id, { employee_id: U.empA1 }, { quiz_answers: [1, 0, 2] })), /crew_mode_has_no_quiz/));
    const r = await asUser(db, U.foremanA, () => insert(db, "signatures", crewSig(m.id, { employee_id: U.empA1 })));
    expect((r.rows[0] as { quiz_score: number | null }).quiz_score).toBeNull();
  });

  it("guests can sign in crew mode only, and are flagged", async () => {
    const m = meeting(CREW_A, U.foremanA);
    await asUser(db, U.foremanA, () => insert(db, "meetings", m));
    const r = await asUser(db, U.foremanA, () => insert(db, "signatures", crewSig(m.id, { guest_name: "Temp Worker Luis" })));
    expect((r.rows[0] as { is_guest: boolean }).is_guest).toBe(true);
    await rejects(
      insert(db, "signatures", { ...individualSig(U.empA1, [1, 0, 2]), employee_id: null, guest_name: "X", identity_method: "guest" }),
      /check constraint/,
    );
  });
});
