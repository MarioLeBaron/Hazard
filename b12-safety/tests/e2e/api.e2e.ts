import crypto from "node:crypto";
import { describe, expect, it, beforeAll } from "vitest";
import { apiSession, makeEmployee, admin } from "./helpers";
import { fakeSignaturePng } from "@/lib/seed/png";
import type { Bootstrap } from "@/lib/app/types";

const sigItem = (talkVersionId: string, answers: number[], png = fakeSignaturePng(crypto.randomInt(1e6))) => ({
  type: "signature", mode: "individual", id: crypto.randomUUID(), talk_version_id: talkVersionId, language: "en",
  signed_at: new Date().toISOString(), gps: { lat: 36.7378, lng: -119.7871, acc: 12 }, device_info: { device_id: "e2e" },
  png_b64: png.toString("base64"), sha256: crypto.createHash("sha256").update(png).digest("hex"),
  quiz_answers: answers, quiz_attempts: 1,
});

describe("PIN login", () => {
  it("wrong PIN → tries left; 5th wrong → locked 15 min; right PIN still locked", async () => {
    const e = await makeEmployee();
    const s = apiSession();
    const wrong = e.pin === "1111" ? "2222" : "1111";
    for (let left = 4; left >= 1; left--) {
      const r = await s.login(e.phone, wrong);
      expect(r.status).toBe(401);
      expect(await r.json()).toMatchObject({ error: "wrong", left });
    }
    expect((await s.login(e.phone, wrong)).status).toBe(423);
    const r = await s.login(e.phone, e.pin);
    expect(r.status).toBe(423);
    expect(await r.json()).toMatchObject({ error: "locked", minutes: 15 });
  });

  it("unknown phone looks the same as a wrong PIN", async () => {
    const r = await apiSession().login("+15550000001", "1234");
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ ok: false, error: "wrong" });
  });

  it("bad input is refused", async () => {
    expect((await apiSession().login("12", "1234")).status).toBe(400);
    expect((await apiSession().login("5595550111", "12a4")).status).toBe(400);
  });

  it("inactive worker can't log in", async () => {
    const e = await makeEmployee();
    await admin().from("profiles").update({ active: false }).eq("id", e.id);
    expect((await apiSession().login(e.phone, e.pin)).status).toBe(401);
  });
});

describe("bootstrap + sync (individual sign-off)", () => {
  let s: ReturnType<typeof apiSession>;
  let boot: Bootstrap;
  let me: Awaited<ReturnType<typeof makeEmployee>>;

  let crewId: string;
  beforeAll(async () => {
    const { makeCrew } = await import("./helpers");
    const c = await makeCrew(1);
    me = c.people[0];
    crewId = c.crewId;
    s = apiSession();
    const r = await s.login(me.phone, me.pin);
    expect(r.status).toBe(200);
    boot = await (await s.call("/api/me/bootstrap")).json();
  });

  it("signed-out requests are refused", async () => {
    expect((await apiSession().call("/api/me/bootstrap")).status).toBe(401);
    expect((await apiSession().call("/api/sync", { method: "POST", body: JSON.stringify({ items: [{}] }) })).status).toBe(401);
  });

  it("bootstrap has this week's released talk with both languages", () => {
    expect(boot.me.id).toBe(me.id);
    expect(boot.week.released).toBe(true);
    expect(boot.talk?.content.en.quiz).toHaveLength(3);
    expect(boot.talk?.content.es.key_points).toHaveLength(5);
    expect(boot.signed_this_week).toBe(false);
  });

  it("3/3 signature is stored; re-sending it is a harmless duplicate", async () => {
    const item = sigItem(boot.talk!.version_id, boot.talk!.quiz_key);
    const r1 = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [item] }) })).json();
    expect(r1.results).toEqual([{ id: item.id, status: "ok" }]);
    const r2 = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [item] }) })).json();
    expect(r2.results[0].status).toBe("duplicate");
    const { data } = await admin().from("signatures").select("employee_id, quiz_score, identity_method, crew_id, signature_path, gps_lat").eq("id", item.id).single();
    expect(data).toMatchObject({ employee_id: me.id, quiz_score: 3, identity_method: "pin_session", crew_id: crewId, gps_lat: 36.7378 });
    const file = await admin().storage.from("signatures").download(data!.signature_path);
    expect(file.error).toBeNull();
    const after = await (await s.call("/api/me/bootstrap")).json();
    expect(after.signed_this_week).toBe(true);
  });

  it("server rejects a failed quiz even if the phone says it passed", async () => {
    const wrong = boot.talk!.quiz_key.map((k, i) => (i === 0 ? (k + 1) % 3 : k));
    const item = sigItem(boot.talk!.version_id, wrong);
    const r = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [item] }) })).json();
    expect(r.results[0]).toMatchObject({ status: "rejected", reason: "quiz_not_passed" });
    // no orphan image left behind for a refused row
    const d = new Date(item.signed_at);
    const path = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${item.id}.png`;
    expect((await admin().storage.from("signatures").download(path)).error).not.toBeNull();
  });

  it("tampered signature image (hash mismatch) is rejected", async () => {
    const item = { ...sigItem(boot.talk!.version_id, boot.talk!.quiz_key), sha256: "0".repeat(64) };
    const r = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [item] }) })).json();
    expect(r.results[0]).toMatchObject({ status: "rejected", reason: "hash_mismatch" });
  });

  it("can't sign as someone else: server always uses the logged-in person", async () => {
    const other = await makeEmployee();
    const item = { ...sigItem(boot.talk!.version_id, boot.talk!.quiz_key), employee_id: other.id };
    const r = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [item] }) })).json();
    expect(r.results[0].status).toBe("ok");
    const { data } = await admin().from("signatures").select("employee_id").eq("id", item.id).single();
    expect(data!.employee_id).toBe(me.id);
  });

  it("a bad item doesn't block the good ones in the same batch", async () => {
    const good = sigItem(boot.talk!.version_id, boot.talk!.quiz_key);
    const r = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [{ id: "x", type: "nope" }, good] }) })).json();
    expect(r.results.map((x: { status: string }) => x.status)).toEqual(["rejected", "ok"]);
  });

  it("employee can't create a crew meeting", async () => {
    const r = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [{
      type: "meeting", id: crypto.randomUUID(), talk_version_id: boot.talk!.version_id, crew_id: "20000000-0000-4000-8000-00000000000a",
      jobsite_id: "10000000-0000-4000-8000-000000000001", language: "en", started_at: new Date().toISOString(), ended_at: new Date().toISOString(),
      gps: null, device_info: { device_id: "e2e" }, discussion_notes: null,
    }] }) })).json();
    expect(r.results[0]).toMatchObject({ status: "rejected", reason: "not_allowed" });
  });
});

describe("crew sync security", () => {
  it("foreman can't record a meeting for a crew they don't lead", async () => {
    const { makeCrew } = await import("./helpers");
    const mine = await makeCrew(1);
    const other = await makeCrew(1);
    const s = apiSession();
    await s.login(mine.foreman.phone, mine.foreman.pin);
    const bundle = await (await s.call("/api/crew/bundle")).json();
    expect(bundle.crews.map((c: { id: string }) => c.id)).toEqual([mine.crewId]); // only own crew visible
    const tv = bundle.talks[0]?.version_id ?? (await (await s.call(`/api/talks/${bundle.library[0].talk_id}`)).json()).version_id;
    const meeting = {
      type: "meeting", id: crypto.randomUUID(), talk_version_id: tv, crew_id: other.crewId,
      jobsite_id: "10000000-0000-4000-8000-000000000001", language: "en", started_at: new Date().toISOString(), ended_at: new Date().toISOString(),
      gps: null, device_info: { device_id: "e2e" }, discussion_notes: null,
    };
    const r = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [meeting] }) })).json();
    expect(r.results[0]).toMatchObject({ status: "rejected", reason: "not_allowed" });
  });

  it("crew signature arriving before its meeting is retried, not rejected", async () => {
    const { makeCrew } = await import("./helpers");
    const c = await makeCrew(1);
    const s = apiSession();
    await s.login(c.foreman.phone, c.foreman.pin);
    const bundle = await (await s.call("/api/crew/bundle")).json();
    const tv = (await (await s.call(`/api/talks/${bundle.library[0].talk_id}`)).json()).version_id;
    const png = fakeSignaturePng(crypto.randomInt(1e6));
    const sig = {
      type: "signature", mode: "crew", id: crypto.randomUUID(), meeting_id: crypto.randomUUID(), talk_version_id: tv, language: "en",
      signed_at: new Date().toISOString(), gps: null, device_info: { device_id: "e2e" }, png_b64: png.toString("base64"),
      sha256: crypto.createHash("sha256").update(png).digest("hex"), employee_id: c.people[0].id, guest_name: null,
    };
    const r = await (await s.call("/api/sync", { method: "POST", body: JSON.stringify({ items: [sig] }) })).json();
    expect(r.results[0]).toMatchObject({ status: "retry", reason: "meeting_not_found" });
  });
});
