import Dexie, { type EntityTable } from "dexie";
import type { SyncItem } from "@/lib/sync/schema";

/** Everything the phone keeps offline. One database per browser profile. */
export type OutboxRow = {
  id: string;
  type: SyncItem["type"];
  created_at: string;
  status: "pending" | "rejected";
  attempts: number;
  last_error?: string;
  item: SyncItem;
  /** Who queued it, so a different person logging in on a shared device doesn't upload under the wrong session. */
  owner_id: string;
};
export type KvRow = { key: string; value: unknown; saved_at: string };
export type VideoRow = { key: string; version_id: string; lang: "en" | "es"; blob: Blob; size: number; saved_at: string };

export class B12Db extends Dexie {
  outbox!: EntityTable<OutboxRow, "id">;
  kv!: EntityTable<KvRow, "key">;
  videos!: EntityTable<VideoRow, "key">;
  constructor(name = "b12-safety") {
    super(name);
    this.version(1).stores({ outbox: "id, status, created_at, owner_id", kv: "key", videos: "key, version_id" });
  }
}

let _db: B12Db | null = null;
export const db = () => (_db ??= new B12Db());
/** Tests only. */
export const _setDb = (d: B12Db | null) => { _db = d; };
