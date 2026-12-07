import { describe, expect, it } from "vitest";
import { SyncItem, syncOrder } from "@/lib/sync/schema";
import { classify, signaturePath } from "@/lib/sync/server";

const U = "11111111-1111-4111-8111-111111111111";
const png = Buffer.alloc(200, 1).toString("base64");
const sig = {
  type: "signature", mode: "individual", id: U, talk_version_id: U, language: "es",
  signed_at: "2026-12-07T15:04:00.000Z", gps: null, device_info: { device_id: "d1" },
  png_b64: png, sha256: "a".repeat(64), quiz_answers: [2, 0, 1], quiz_attempts: 1,
};

describe("sync item validation", () => {
  it("accepts a well-formed individual signature", () => {
    expect(SyncItem.safeParse(sig).success).toBe(true);
  });
  it("rejects bad quiz answers, bad hash, extra device fields", () => {
    expect(SyncItem.safeParse({ ...sig, quiz_answers: [2, 0] }).success).toBe(false);
    expect(SyncItem.safeParse({ ...sig, quiz_answers: [2, 0, 7] }).success).toBe(false);
    expect(SyncItem.safeParse({ ...sig, sha256: "xyz" }).success).toBe(false);
    expect(SyncItem.safeParse({ ...sig, device_info: { device_id: "d", evil: 1 } }).success).toBe(false);
  });
  it("crew signature needs exactly one of employee / guest", () => {
    const crew = { ...sig, mode: "crew", meeting_id: U, quiz_answers: undefined, quiz_attempts: undefined };
    expect(SyncItem.safeParse({ ...crew, employee_id: U, guest_name: null }).success).toBe(true);
    expect(SyncItem.safeParse({ ...crew, employee_id: null, guest_name: "Pedro" }).success).toBe(true);
    expect(SyncItem.safeParse({ ...crew, employee_id: U, guest_name: "Pedro" }).success).toBe(false);
    expect(SyncItem.safeParse({ ...crew, employee_id: null, guest_name: null }).success).toBe(false);
    expect(SyncItem.safeParse({ ...crew, employee_id: null, guest_name: "   " }).success).toBe(false);
  });
});

describe("sync result mapping", () => {
  it("unique violation = duplicate (safe retry)", () => expect(classify(U, { code: "23505", message: "dup" }).status).toBe("duplicate"));
  it("trigger reason is passed back", () => {
    expect(classify(U, { code: "P0001", message: "quiz_not_passed: score 2/3" })).toEqual({ id: U, status: "rejected", reason: "quiz_not_passed" });
  });
  it("RLS denial = not_allowed", () => expect(classify(U, { code: "42501", message: "new row violates row-level security" }).reason).toBe("not_allowed"));
  it("unknown/server errors = retry later", () => expect(classify(U, { code: "08006", message: "connection lost" }).status).toBe("retry"));
  it("no error = ok", () => expect(classify(U, null).status).toBe("ok"));
});

describe("helpers", () => {
  it("signature path is year/month/id.png (UTC)", () => {
    expect(signaturePath(U, "2026-12-31T23:30:00-08:00")).toBe(`2027/01/${U}.png`);
  });
  it("meetings sync before their signatures", () => {
    const order = syncOrder([{ type: "signature", n: 1 }, { type: "meeting", n: 2 }, { type: "signature", n: 3 }]);
    expect(order.map((o) => o.n)).toEqual([2, 1, 3]);
  });
});
