import { NextResponse } from "next/server";
import { getMe, userClient } from "@/lib/supabase/server";
import { buildCrewBundle } from "@/lib/app/crew-bundle";

export async function GET() {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  if (me.role === "employee") return NextResponse.json({ error: "foremen_only" }, { status: 403 });
  return NextResponse.json(await buildCrewBundle(await userClient(), me), { headers: { "cache-control": "no-store" } });
}
