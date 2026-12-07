import { db, type OutboxRow } from "./db";
import { MAX_BATCH, syncOrder, type SyncItem, type SyncResponse } from "@/lib/sync/schema";

export const OUTBOX_EVENT = "b12-outbox";
const emit = () => { if (typeof window !== "undefined") window.dispatchEvent(new Event(OUTBOX_EVENT)); };

export async function enqueue(item: SyncItem, ownerId: string): Promise<void> {
  await db().outbox.put({ id: item.id, type: item.type, created_at: new Date().toISOString(), status: "pending", attempts: 0, item, owner_id: ownerId });
  emit();
}

export async function counts(ownerId?: string): Promise<{ pending: number; rejected: number }> {
  const all = await db().outbox.toArray();
  const mine = ownerId ? all.filter((r) => r.owner_id === ownerId) : all;
  return { pending: mine.filter((r) => r.status === "pending").length, rejected: mine.filter((r) => r.status === "rejected").length };
}

export async function rejectedRows(ownerId: string): Promise<OutboxRow[]> {
  return (await db().outbox.where("status").equals("rejected").toArray()).filter((r) => r.owner_id === ownerId);
}

export type SyncOutcome = { sent: number; ok: number; rejected: number; left: number; offline?: boolean; needLogin?: boolean };

let running: Promise<SyncOutcome> | null = null;

/**
 * Upload pending items in batches (meetings first). Safe to call often: concurrent calls share one run.
 * ok/duplicate → removed · rejected → kept and flagged · retry/network error → kept for next time.
 */
export function syncNow(ownerId: string, fetchImpl: typeof fetch = fetch): Promise<SyncOutcome> {
  running ??= run(ownerId, fetchImpl).finally(() => { running = null; });
  return running;
}

async function run(ownerId: string, fetchImpl: typeof fetch): Promise<SyncOutcome> {
  const out: SyncOutcome = { sent: 0, ok: 0, rejected: 0, left: 0 };
  const pending = syncOrder(
    (await db().outbox.where("status").equals("pending").sortBy("created_at")).filter((r) => r.owner_id === ownerId),
  );
  for (let i = 0; i < pending.length; i += MAX_BATCH) {
    const batch = pending.slice(i, i + MAX_BATCH);
    let res: Response;
    try {
      res = await fetchImpl("/api/sync", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ items: batch.map((r) => r.item) }),
        credentials: "same-origin",
      });
    } catch {
      out.offline = true;
      break;
    }
    if (res.status === 401) { out.needLogin = true; break; }
    if (!res.ok) break; // server trouble: try later
    const { results } = (await res.json()) as SyncResponse;
    out.sent += batch.length;
    await db().transaction("rw", db().outbox, async () => {
      for (const r of results) {
        if (r.status === "ok" || r.status === "duplicate") {
          await db().outbox.delete(r.id);
          out.ok++;
        } else if (r.status === "rejected") {
          await db().outbox.update(r.id, { status: "rejected", last_error: r.reason ?? "rejected" });
          out.rejected++;
        } else {
          const row = await db().outbox.get(r.id);
          if (row) await db().outbox.update(r.id, { attempts: row.attempts + 1, last_error: r.reason });
        }
      }
    });
  }
  out.left = (await counts(ownerId)).pending;
  emit();
  return out;
}
