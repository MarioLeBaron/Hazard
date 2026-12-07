import { NextResponse } from "next/server";
import { userClient } from "@/lib/supabase/server";

export async function POST() {
  const sb = await userClient();
  await sb.auth.signOut();
  return NextResponse.json({ ok: true });
}
