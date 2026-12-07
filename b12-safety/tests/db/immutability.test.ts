import { describe, it, expect, beforeAll } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb, asUser, rejects } from "./harness";
import { loadFixtures, insert, individualSig, meeting, crewSig, U, CREW_A, TALK } from "./fixtures";

describe("signature records are append-only", () => {
  let db: PGlite;
  let sigId: string;
  let meetingId: string;

  beforeAll(async () => {
    db = await freshDb();
    await loadFixtures(db);
    const s = individualSig(U.empA1, [1, 0, 2]);
    await insert(db, "signatures", s);
    sigId = s.id;
    const m = meeting(CREW_A, U.foremanA);
    await insert(db, "meetings", m);
    meetingId = m.id;
  });

  it("blocks UPDATE even for the database owner / service role", async () => {
    await rejects(db.query(`update public.signatures set language = 'es' where id = $1`, [sigId]), /append_only/);
  });

  it("blocks DELETE even for the database owner / service role", async () => {
    await rejects(db.query(`delete from public.signatures where id = $1`, [sigId]), /append_only/);
  });

  it("blocks TRUNCATE", async () => {
    await rejects(db.exec(`truncate public.signatures cascade`), /append_only/);
  });

  it("meetings, talk_versions, assignments, releases are append-only too", async () => {
    await rejects(db.query(`update public.meetings set discussion_notes = 'x' where id = $1`, [meetingId]), /append_only/);
    await rejects(db.exec(`delete from public.talk_versions`), /append_only/);
    await db.exec(`insert into public.talk_assignments (week_start, talk_id, source) values ('2027-01-04', '${TALK}', 'auto')`);
    await rejects(db.exec(`update public.talk_assignments set reason = 'x'`), /append_only/);
    await db.exec(`insert into public.weekly_releases (week_start, sent_by) values ('2027-01-04', '${U.admin}')`);
    await rejects(db.exec(`delete from public.weekly_releases`), /append_only/);
  });

  it("authenticated users can't update/delete (no grant) — admin included", async () => {
    await asUser(db, U.admin, async () => {
      await rejects(db.query(`update public.signatures set language = 'es' where id = $1`, [sigId]), /permission denied|append_only/);
      await rejects(db.query(`delete from public.signatures where id = $1`, [sigId]), /permission denied|append_only/);
    });
    await asUser(db, U.empA1, async () => {
      await rejects(db.query(`delete from public.signatures where id = $1`, [sigId]), /permission denied|append_only/);
    });
  });

  it("a correction is a NEW row that needs a note and keeps the same person", async () => {
    await asUser(db, U.admin, async () => {
      await rejects(insert(db, "signatures", individualSig(U.empA1, [1, 0, 2], { corrects_signature_id: sigId })), /check constraint/);
      await rejects(
        insert(db, "signatures", individualSig(U.empA2, [1, 0, 2], { corrects_signature_id: sigId, correction_note: "wrong person" })),
        /correction_must_keep_person/,
      );
      const r = await insert(db, "signatures", individualSig(U.empA1, [1, 0, 2], { corrects_signature_id: sigId, correction_note: "Wrong jobsite" }));
      expect(r.rows.length).toBe(1);
    });
    const orig = await db.query<{ language: string }>(`select language from public.signatures where id = $1`, [sigId]);
    expect(orig.rows[0].language).toBe("en"); // original untouched
  });

  it("only admins can insert corrections", async () => {
    await asUser(db, U.empA1, async () => {
      await rejects(
        insert(db, "signatures", individualSig(U.empA1, [1, 0, 2], { corrects_signature_id: sigId, correction_note: "me" })),
        /row-level security/,
      );
    });
  });

  it("server sets received_at and submitted_by — device can't fake them", async () => {
    const s = individualSig(U.empA2, [1, 0, 2], { received_at: "2000-01-01T00:00:00Z", submitted_by: U.admin });
    await asUser(db, U.empA2, () => insert(db, "signatures", s));
    const r = await db.query<{ received_at: Date; submitted_by: string }>(
      `select received_at, submitted_by from public.signatures where id = $1`, [s.id]);
    expect(new Date(r.rows[0].received_at).getFullYear()).toBeGreaterThan(2020);
    expect(r.rows[0].submitted_by).toBe(U.empA2);
  });

  it("same id twice is a no-op with ON CONFLICT DO NOTHING (idempotent offline sync)", async () => {
    const r = await db.query(`insert into public.signatures (id, mode, employee_id, talk_version_id, language, quiz_answers,
      signature_path, signature_sha256, signed_at, identity_method)
      select id, mode, employee_id, talk_version_id, language, quiz_answers, signature_path, signature_sha256, signed_at, identity_method
      from public.signatures where id = $1 on conflict (id) do nothing returning id`, [sigId]);
    expect(r.rows.length).toBe(0);
  });

  it("crew signature rows inherit crew/foreman/jobsite from the meeting", async () => {
    const s = crewSig(meetingId, { employee_id: U.empA2 }, { crew_id: null, foreman_id: U.admin });
    await asUser(db, U.foremanA, () => insert(db, "signatures", s));
    const r = await db.query<{ crew_id: string; foreman_id: string }>(`select crew_id, foreman_id from public.signatures where id = $1`, [s.id]);
    expect(r.rows[0]).toEqual({ crew_id: CREW_A, foreman_id: U.foremanA });
  });
});
