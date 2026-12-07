import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SyncItem, syncOrder, type ItemResult, type MeetingItem, type CrewSignatureItem, type IndividualSignatureItem } from "./schema";

type Ctx = { me: { id: string; role: string }; user: SupabaseClient; admin: SupabaseClient };
type PgErr = { code?: string; message: string } | null;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Map a database error to an outbox result. Triggers raise P0001 with a readable reason. */
export function classify(id: string, err: PgErr): ItemResult {
  if (!err) return { id, status: "ok" };
  if (err.code === "23505") return { id, status: "duplicate" };
  // The meeting row may simply not have arrived yet (split batch): try again later, don't reject.
  if (err.message.startsWith("meeting_not_found")) return { id, status: "retry", reason: "meeting_not_found" };
  if (err.code === "P0001" || err.code === "42501" || err.code === "23514" || err.code === "23503" || err.code === "22P02") {
    const reason = err.code === "42501" ? "not_allowed" : err.message.split(":")[0].trim().slice(0, 80);
    return { id, status: "rejected", reason };
  }
  return { id, status: "retry", reason: err.message.slice(0, 120) };
}

export function signaturePath(id: string, signedAt: string): string {
  const d = new Date(signedAt);
  return `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${id}.png`;
}

const gpsCols = (g: { lat: number; lng: number; acc: number } | null) => ({
  gps_lat: g ? Number(g.lat.toFixed(6)) : null,
  gps_lng: g ? Number(g.lng.toFixed(6)) : null,
  gps_accuracy_m: g ? Math.round(g.acc) : null,
});

async function storePng(ctx: Ctx, item: IndividualSignatureItem | CrewSignatureItem): Promise<{ path: string; fresh: boolean } | ItemResult> {
  const png = Buffer.from(item.png_b64, "base64");
  if (png.length > 300_000 || !png.subarray(0, 8).equals(PNG_MAGIC)) return { id: item.id, status: "rejected", reason: "bad_png" };
  const hash = createHash("sha256").update(png).digest("hex");
  if (hash !== item.sha256) return { id: item.id, status: "rejected", reason: "hash_mismatch" };
  const path = signaturePath(item.id, item.signed_at);
  const up = await ctx.admin.storage.from("signatures").upload(path, png, { contentType: "image/png", upsert: false });
  // Already there = an earlier attempt uploaded it but didn't finish the row. Fine (same id, same hash).
  if (up.error && !/exists|duplicate/i.test(up.error.message)) return { id: item.id, status: "retry", reason: "upload_failed" };
  return { path, fresh: !up.error };
}

async function syncMeeting(ctx: Ctx, m: MeetingItem): Promise<ItemResult> {
  const { error } = await ctx.user.from("meetings").insert({
    id: m.id, talk_version_id: m.talk_version_id, crew_id: m.crew_id, jobsite_id: m.jobsite_id,
    foreman_id: ctx.me.id, language: m.language, started_at: m.started_at, ended_at: m.ended_at,
    ...gpsCols(m.gps), device_info: m.device_info, discussion_notes: m.discussion_notes,
  });
  return classify(m.id, error);
}

async function syncSignature(ctx: Ctx, s: IndividualSignatureItem | CrewSignatureItem): Promise<ItemResult> {
  const stored = await storePng(ctx, s);
  if ("status" in stored) return stored;
  const common = {
    id: s.id, talk_version_id: s.talk_version_id, language: s.language, signed_at: s.signed_at,
    ...gpsCols(s.gps), device_info: s.device_info, signature_path: stored.path, signature_sha256: s.sha256,
  };
  const row: Record<string, unknown> = s.mode === "individual"
    ? { ...common, mode: "individual", employee_id: ctx.me.id, identity_method: "pin_session", quiz_answers: s.quiz_answers, quiz_attempts: s.quiz_attempts }
    : { ...common, mode: "crew", meeting_id: s.meeting_id, employee_id: s.employee_id, guest_name: s.guest_name,
        identity_method: s.employee_id ? "crew_name_tap" : "guest" };
  const { error } = await ctx.user.from("signatures").insert(row);
  const result = classify(s.id, error);
  // No row for this image → don't leave the file behind. Keep it only when the row exists
  // (ok, or "duplicate" of an earlier attempt that uploaded this same file).
  if (result.status !== "ok" && !(result.status === "duplicate" && !stored.fresh)) {
    await ctx.admin.storage.from("signatures").remove([stored.path]).catch(() => {});
  }
  return result;
}

/** Process one batch. Never throws for a single bad item; each item gets its own result. */
export async function processBatch(ctx: Ctx, raw: unknown[]): Promise<ItemResult[]> {
  const parsed: { item?: SyncItem; result?: ItemResult }[] = raw.map((r) => {
    const p = SyncItem.safeParse(r);
    const id = typeof (r as { id?: unknown })?.id === "string" ? (r as { id: string }).id : "unknown";
    return p.success ? { item: p.data } : { result: { id, status: "rejected", reason: "invalid" } };
  });
  const results = new Map<string, ItemResult>();
  for (const p of parsed) if (p.result) results.set(p.result.id, p.result);
  for (const item of syncOrder(parsed.flatMap((p) => (p.item ? [p.item] : [])))) {
    try {
      results.set(item.id, item.type === "meeting" ? await syncMeeting(ctx, item) : await syncSignature(ctx, item));
    } catch (e) {
      results.set(item.id, { id: item.id, status: "retry", reason: (e as Error).message.slice(0, 120) });
    }
  }
  return raw.map((r, i) => results.get(parsed[i].item?.id ?? parsed[i].result!.id)!);
}
