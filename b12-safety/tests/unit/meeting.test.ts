import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { B12Db, _setDb, db } from "@/lib/client/db";
import { finishMeeting, loadDraft, saveDraft, toItems, type MeetingDraft } from "@/lib/client/meeting";
import { SyncItem } from "@/lib/sync/schema";
import type { WeekTalk } from "@/lib/app/types";

const U = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const draft = (): MeetingDraft => ({
  id: U(1), crew_id: U(2), crew_name: "Crew A", jobsite_id: U(3), jobsite_name: "Site",
  talk: { version_id: U(4) } as WeekTalk, language: "es", started_at: "2026-12-07T15:00:00.000Z",
  gps: { lat: 36.7, lng: -119.7, acc: 10 }, device_info: { device_id: "tab" }, notes: "  cords in hallway  ",
  roster: [{ id: U(5), full_name: "José" }, { id: U(6), full_name: "Luis" }],
  sigs: [
    { id: U(7), employee_id: U(5), guest_name: null, full_name: "José", signed_at: "2026-12-07T15:10:00.000Z", png_b64: "A".repeat(200), sha256: "a".repeat(64) },
    { id: U(8), employee_id: null, guest_name: "Pedro", full_name: "Pedro", signed_at: "2026-12-07T15:11:00.000Z", png_b64: "A".repeat(200), sha256: "b".repeat(64) },
  ],
});

beforeEach(() => { _setDb(new B12Db(`m-${Math.random()}`)); });
afterEach(async () => { await db().delete(); _setDb(null); });

describe("crew meeting packaging", () => {
  it("meeting + signatures are valid sync items; crew context comes from the meeting", () => {
    const { meeting, sigs } = toItems(draft(), "2026-12-07T15:20:00.000Z");
    expect(SyncItem.safeParse(meeting).success).toBe(true);
    for (const s of sigs) expect(SyncItem.safeParse(s).success).toBe(true);
    expect(meeting.discussion_notes).toBe("cords in hallway");
    expect(sigs.every((s) => s.meeting_id === meeting.id && s.talk_version_id === meeting.talk_version_id && s.language === "es")).toBe(true);
    expect(sigs[1]).toMatchObject({ employee_id: null, guest_name: "Pedro" });
  });
  it("device clock going backwards never makes end before start", () => {
    const { meeting } = toItems(draft(), "2026-12-07T14:00:00.000Z");
    expect(meeting.ended_at).toBe(meeting.started_at);
  });
  it("empty notes are stored as null", () => {
    expect(toItems({ ...draft(), notes: "   " }, "2026-12-07T15:20:00.000Z").meeting.discussion_notes).toBeNull();
  });
  it("draft survives a reload; finishing queues meeting first and clears the draft", async () => {
    await saveDraft("f1", draft());
    expect((await loadDraft("f1"))?.sigs).toHaveLength(2);
    Object.defineProperty(globalThis, "navigator", { value: { onLine: false }, configurable: true });
    await finishMeeting("f1", draft(), "2026-12-07T15:20:00.000Z");
    expect(await loadDraft("f1")).toBeNull();
    const rows = await db().outbox.orderBy("created_at").toArray();
    expect(rows.map((r) => r.type)).toEqual(["meeting", "signature", "signature"]);
  });
});
