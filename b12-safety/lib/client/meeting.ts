import { db } from "./db";
import { enqueue, syncNow, type SyncOutcome } from "./outbox";
import type { WeekTalk } from "@/lib/app/types";
import type { CrewSignatureItem, MeetingItem } from "@/lib/sync/schema";

/**
 * A crew meeting in progress lives as a draft on the tablet (survives refresh / dead battery).
 * Only on "Finish" do the meeting + its signatures go to the outbox together, meeting first,
 * so the server never sees a signature for a meeting it doesn't have.
 */
export type DraftSig = { id: string; employee_id: string | null; guest_name: string | null; full_name: string; signed_at: string; png_b64: string; sha256: string };
export type MeetingDraft = {
  id: string;
  crew_id: string;
  crew_name: string;
  jobsite_id: string;
  jobsite_name: string;
  talk: WeekTalk;
  language: "en" | "es";
  started_at: string;
  gps: MeetingItem["gps"];
  device_info: MeetingItem["device_info"];
  notes: string;
  roster: { id: string; full_name: string }[];
  sigs: DraftSig[];
};

const key = (owner: string) => `meeting-draft:${owner}`;

export async function loadDraft(owner: string): Promise<MeetingDraft | null> {
  return ((await db().kv.get(key(owner)))?.value as MeetingDraft | undefined) ?? null;
}
export async function saveDraft(owner: string, d: MeetingDraft): Promise<void> {
  await db().kv.put({ key: key(owner), value: d, saved_at: new Date().toISOString() });
}
export async function discardDraft(owner: string): Promise<void> {
  await db().kv.delete(key(owner));
}

export function toItems(d: MeetingDraft, endedAt: string): { meeting: MeetingItem; sigs: CrewSignatureItem[] } {
  const meeting: MeetingItem = {
    type: "meeting", id: d.id, talk_version_id: d.talk.version_id, crew_id: d.crew_id, jobsite_id: d.jobsite_id,
    language: d.language, started_at: d.started_at, ended_at: endedAt < d.started_at ? d.started_at : endedAt,
    gps: d.gps, device_info: d.device_info, discussion_notes: d.notes.trim() ? d.notes.trim().slice(0, 2000) : null,
  };
  const sigs: CrewSignatureItem[] = d.sigs.map((s) => ({
    type: "signature", mode: "crew", id: s.id, meeting_id: d.id, talk_version_id: d.talk.version_id,
    language: d.language, signed_at: s.signed_at, gps: d.gps, device_info: d.device_info,
    png_b64: s.png_b64, sha256: s.sha256, employee_id: s.employee_id, guest_name: s.guest_name,
  }));
  return { meeting, sigs };
}

/** Finish: queue meeting + signatures, drop the draft, try to upload right away. */
export async function finishMeeting(owner: string, d: MeetingDraft, endedAt = new Date().toISOString()): Promise<SyncOutcome | null> {
  const { meeting, sigs } = toItems(d, endedAt);
  await enqueue(meeting, owner);
  for (const s of sigs) await enqueue(s, owner);
  await discardDraft(owner);
  return typeof navigator !== "undefined" && navigator.onLine ? syncNow(owner) : null;
}
