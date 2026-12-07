import { NextResponse } from "next/server";
import { adminClient } from "@/lib/supabase/admin";
import { getMe, userClient } from "@/lib/supabase/server";
import { SyncRequest, type SyncResponse } from "@/lib/sync/schema";
import { processBatch } from "@/lib/sync/server";

export const runtime = "nodejs";

/** Batch upload from the device outbox. Idempotent: device-made UUIDs, duplicates reported as "duplicate". */
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  const body = SyncRequest.safeParse(await req.json().catch(() => null));
  if (!body.success) return NextResponse.json({ error: "bad_request" }, { status: 400 });
  const results = await processBatch({ me, user: await userClient(), admin: adminClient() }, body.data.items);
  return NextResponse.json({ results } satisfies SyncResponse);
}
