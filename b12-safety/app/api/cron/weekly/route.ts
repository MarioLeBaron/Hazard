import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { exportWeek } from "@/lib/reports/run";
import { addWeeks, proposedTalkNumber } from "@/lib/rotation";
import { localDate, weekStart } from "@/lib/workdays";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * Monday 5–6 am PT (vercel.json). Needs CRON_SECRET (Vercel sends it as a Bearer token).
 * 1) Puts the rotation's suggested talk on this week if nothing is chosen yet (does NOT send it:
 *    the Safety Manager still reviews and sends).
 * 2) Saves last week's CSV + PDF to the reports bucket and Google Drive (if set up).
 */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = (req.headers.get("authorization") ?? "").replace(/^Bearer /, "");
  if (!secret || secret.length < 16) return NextResponse.json({ error: "CRON_SECRET not set" }, { status: 503 });
  const a = Buffer.from(got), b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const sb = adminClient();
  const { data: s, error } = await sb.from("company_settings").select("timezone, rotation_start_week").eq("id", 1).single();
  if (error || !s) return NextResponse.json({ error: error?.message ?? "settings" }, { status: 500 });
  const week = weekStart(localDate(new Date(), s.timezone));

  let proposed: number | null = null;
  const { count } = await sb.from("talk_assignments").select("id", { count: "exact", head: true }).eq("week_start", week).is("crew_id", null);
  if (!count) {
    proposed = proposedTalkNumber(week, s.rotation_start_week);
    const { data: t } = await sb.from("talks").select("id").eq("number", proposed).eq("active", true).maybeSingle();
    if (t) await sb.from("talk_assignments").insert({ week_start: week, crew_id: null, talk_id: t.id, source: "auto" });
    else proposed = null;
  }
  const last = addWeeks(week, -1);
  const report = await exportWeek({ data: sb, service: sb, week: last, timezone: s.timezone, by: null, drive: true });
  return NextResponse.json({ ok: true, week, proposed, reportWeek: last, ...report });
}
