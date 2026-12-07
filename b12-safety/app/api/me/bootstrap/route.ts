import { NextResponse } from "next/server";
import { getMe, userClient } from "@/lib/supabase/server";
import { buildBootstrap } from "@/lib/app/bootstrap";

export async function GET() {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  const data = await buildBootstrap(await userClient(), me);
  return NextResponse.json(data, { headers: { "cache-control": "no-store" } });
}
