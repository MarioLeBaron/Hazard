import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { B12Db, _setDb, db } from "@/lib/client/db";
import { counts, enqueue, syncNow } from "@/lib/client/outbox";
import type { IndividualSignatureItem, ItemResult } from "@/lib/sync/schema";

const owner = "owner-1";
let n = 0;
const item = (): IndividualSignatureItem => ({
  type: "signature", mode: "individual", id: `00000000-0000-4000-8000-${String(++n).padStart(12, "0")}`,
  talk_version_id: "11111111-1111-4111-8111-111111111111", language: "en", signed_at: new Date().toISOString(),
  gps: null, device_info: { device_id: "d" }, png_b64: "A".repeat(200), sha256: "a".repeat(64),
  quiz_answers: [0, 1, 2], quiz_attempts: 1,
});

/** Fake /api/sync: decides each item's fate with `fate(id)`. */
function fakeServer(fate: (id: string) => ItemResult["status"] | "offline" | 401, calls: unknown[][] = []) {
  return (async (_url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body)) as { items: { id: string }[] };
    calls.push(body.items);
    const first = fate(body.items[0].id);
    if (first === "offline") throw new TypeError("Failed to fetch");
    if (first === 401) return new Response("{}", { status: 401 });
    return new Response(JSON.stringify({ results: body.items.map((i) => ({ id: i.id, status: fate(i.id), reason: "x" })) }), { status: 200 });
  }) as unknown as typeof fetch;
}

beforeEach(() => { _setDb(new B12Db(`test-${Math.random()}`)); });
afterEach(async () => { await db().delete(); _setDb(null); });

describe("offline outbox", () => {
  it("keeps signatures on the device while offline, uploads when back online", async () => {
    const a = item(), b = item();
    await enqueue(a, owner); await enqueue(b, owner);
    let r = await syncNow(owner, fakeServer(() => "offline"));
    expect(r.offline).toBe(true);
    expect((await counts(owner)).pending).toBe(2);
    r = await syncNow(owner, fakeServer(() => "ok"));
    expect(r.ok).toBe(2);
    expect(await counts(owner)).toEqual({ pending: 0, rejected: 0 });
  });

  it("duplicate (already uploaded earlier) is treated as done — no double records", async () => {
    await enqueue(item(), owner);
    await syncNow(owner, fakeServer(() => "duplicate"));
    expect((await counts(owner)).pending).toBe(0);
  });

  it("rejected items stay on the device, flagged, and are not resent", async () => {
    const bad = item(), good = item();
    await enqueue(bad, owner); await enqueue(good, owner);
    const calls: unknown[][] = [];
    await syncNow(owner, fakeServer((id) => (id === bad.id ? "rejected" : "ok"), calls));
    expect(await counts(owner)).toEqual({ pending: 0, rejected: 1 });
    await syncNow(owner, fakeServer(() => "ok", calls));
    expect(calls.length).toBe(1); // nothing pending → no second request
  });

  it("server 'retry' keeps the item pending and counts the attempt", async () => {
    const a = item();
    await enqueue(a, owner);
    await syncNow(owner, fakeServer(() => "retry"));
    const row = await db().outbox.get(a.id);
    expect(row?.status).toBe("pending");
    expect(row?.attempts).toBe(1);
  });

  it("expired session → stops and asks to log in, nothing lost", async () => {
    await enqueue(item(), owner);
    const r = await syncNow(owner, fakeServer(() => 401));
    expect(r.needLogin).toBe(true);
    expect((await counts(owner)).pending).toBe(1);
  });

  it("only uploads the logged-in person's items on a shared device", async () => {
    await enqueue(item(), "someone-else");
    const calls: unknown[][] = [];
    await syncNow(owner, fakeServer(() => "ok", calls));
    expect(calls.length).toBe(0);
    expect((await counts("someone-else")).pending).toBe(1);
  });

  it("sends in batches of 20, meetings first", async () => {
    for (let i = 0; i < 25; i++) await enqueue(item(), owner);
    const calls: { id: string }[][] = [];
    await syncNow(owner, fakeServer(() => "ok", calls as unknown[][]));
    expect(calls.map((c) => c.length)).toEqual([20, 5]);
  });

  it("concurrent sync calls share one run (no double upload)", async () => {
    await enqueue(item(), owner);
    const calls: unknown[][] = [];
    const f = fakeServer(() => "ok", calls);
    await Promise.all([syncNow(owner, f), syncNow(owner, f), syncNow(owner, f)]);
    expect(calls.length).toBe(1);
  });
});
