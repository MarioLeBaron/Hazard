import { NextResponse } from "next/server";
import { getMe, userClient } from "@/lib/supabase/server";
import { loadTalk } from "@/lib/app/bootstrap";

/** One talk's current version (foreman picking a different talk than this week's). */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "not_signed_in" }, { status: 401 });
  if (me.role === "employee") return NextResponse.json({ error: "foremen_only" }, { status: 403 });
  const { id } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "bad_id" }, { status: 400 });
  const talk = await loadTalk(await userClient(), id);
  return talk ? NextResponse.json(talk) : NextResponse.json({ error: "not_found" }, { status: 404 });
}
