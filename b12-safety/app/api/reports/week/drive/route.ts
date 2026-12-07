import { NextResponse } from "next/server";
import { getMe, userClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { exportWeek } from "@/lib/reports/run";
import { weekStart } from "@/lib/workdays";

export const runtime = "nodejs";
export const maxDuration = 60;

/** POST { week } — save the week's CSV + PDF to the reports bucket and Google Drive (if set up). Admin only. */
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "login" }, { status: 401 });
  if (me.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { week: w } = (await req.json().catch(() => ({}))) as { week?: string };
  if (!w || !/^\d{4}-\d{2}-\d{2}$/.test(w)) return NextResponse.json({ error: "bad week" }, { status: 400 });
  const sb = await userClient();
  const { data: s } = await sb.from("company_settings").select("timezone").eq("id", 1).single();
  const r = await exportWeek({ data: sb, service: adminClient(), week: weekStart(w), timezone: s?.timezone ?? "America/Los_Angeles", by: me.id, drive: true });
  return NextResponse.json({ ok: true, ...r });
}
