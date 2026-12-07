import { NextResponse } from "next/server";
import { getMe, userClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { buildWeekFiles, logExport, weekFileName } from "@/lib/reports/run";
import { weekStart } from "@/lib/workdays";

export const runtime = "nodejs";
export const maxDuration = 60;

/** GET ?w=YYYY-MM-DD&format=csv|pdf — admin only. */
export async function GET(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "login" }, { status: 401 });
  if (me.role !== "admin") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const u = new URL(req.url);
  const w = u.searchParams.get("w") ?? "";
  const format = u.searchParams.get("format") === "pdf" ? "pdf" : "csv";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(w)) return NextResponse.json({ error: "bad week" }, { status: 400 });
  const week = weekStart(w);
  const sb = await userClient();
  const { data: s } = await sb.from("company_settings").select("timezone").eq("id", 1).single();
  const files = await buildWeekFiles(sb, week, s?.timezone ?? "America/Los_Angeles");
  await logExport(adminClient(), [{ kind: format === "pdf" ? "weekly_pdf" : "weekly_csv", params: { week, download: true, ...files.counts }, created_by: me.id }]);
  const bytes = format === "pdf" ? files.pdf : files.csv;
  return new NextResponse(Buffer.from(bytes), {
    headers: {
      "content-type": format === "pdf" ? "application/pdf" : "text/csv; charset=utf-8",
      "content-disposition": `${format === "pdf" ? "inline" : "attachment"}; filename="${weekFileName(week, format)}"`,
      "cache-control": "private, no-store",
    },
  });
}
