import { z } from "zod";

/**
 * What a device queues offline and later POSTs to /api/sync.
 * Shared by the browser outbox and the server so both agree on the shape.
 */
const uuid = z.uuid();
const iso = z.iso.datetime({ offset: true });
const lang = z.enum(["en", "es"]);
const gps = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180), acc: z.number().min(0).max(100000) }).nullable();
export const DeviceInfo = z.object({
  device_id: z.string().max(64),
  ua: z.string().max(400).optional(),
  app_version: z.string().max(32).optional(),
}).strict();
/** PNG as base64 (no data: prefix). ~300 KB max decoded. */
const pngB64 = z.string().min(100).max(400_000).regex(/^[A-Za-z0-9+/=]+$/);
const sha = z.string().regex(/^[0-9a-f]{64}$/);

export const MeetingItem = z.object({
  type: z.literal("meeting"),
  id: uuid,
  talk_version_id: uuid,
  crew_id: uuid,
  jobsite_id: uuid,
  language: lang,
  started_at: iso,
  ended_at: iso,
  gps,
  device_info: DeviceInfo,
  discussion_notes: z.string().max(2000).nullable(),
});

const sigBase = {
  type: z.literal("signature"),
  id: uuid,
  talk_version_id: uuid,
  language: lang,
  signed_at: iso,
  gps,
  device_info: DeviceInfo,
  png_b64: pngB64,
  sha256: sha,
};

/** Employee signs on their own phone after passing the quiz. */
export const IndividualSignatureItem = z.object({
  ...sigBase,
  mode: z.literal("individual"),
  quiz_answers: z.array(z.number().int().min(0).max(2)).length(3),
  quiz_attempts: z.number().int().min(1).max(50),
});

/** Worker signs on the foreman's tablet during a crew meeting (no quiz, D4). */
export const CrewSignatureItem = z.object({
  ...sigBase,
  mode: z.literal("crew"),
  meeting_id: uuid,
  employee_id: uuid.nullable(),
  guest_name: z.string().trim().min(1).max(120).nullable(),
}).refine((s) => (s.employee_id === null) !== (s.guest_name === null), { message: "employee_id xor guest_name" });

export const SyncItem = z.union([MeetingItem, IndividualSignatureItem, CrewSignatureItem]);
export type SyncItem = z.infer<typeof SyncItem>;
export type MeetingItem = z.infer<typeof MeetingItem>;
export type IndividualSignatureItem = z.infer<typeof IndividualSignatureItem>;
export type CrewSignatureItem = z.infer<typeof CrewSignatureItem>;

export const MAX_BATCH = 20;
export const SyncRequest = z.object({ items: z.array(z.unknown()).min(1).max(MAX_BATCH) });

/** ok/duplicate → remove from device. rejected → keep + show error. retry → try again later. */
export type ItemResult = { id: string; status: "ok" | "duplicate" | "rejected" | "retry"; reason?: string };
export type SyncResponse = { results: ItemResult[] };

/** Meetings must reach the server before their crew signatures. */
export function syncOrder<T extends { type: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => (a.type === "meeting" ? 0 : 1) - (b.type === "meeting" ? 0 : 1));
}
