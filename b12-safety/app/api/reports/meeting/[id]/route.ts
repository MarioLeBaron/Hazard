import { NextResponse } from "next/server";
import { getMe, userClient } from "@/lib/supabase/server";
import { adminClient } from "@/lib/supabase/admin";
import { loadMeeting, loadSignatureImages } from "@/lib/reports/data";
import { meetingSheet } from "@/lib/reports/pdf";
import { buildSignInSheetPdf } from "@/lib/pdf/sign-in-sheet";
import { logExport, logoBytes, meetingFileName } from "@/lib/reports/run";
import { localDate } from "@/lib/workdays";

export const runtime = "nodejs";

/** Branded sign-in sheet for one crew meeting. Admin, or the foreman of that crew (RLS decides). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "login" }, { status: 401 });
  if (me.role === "employee") return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "bad id" }, { status: 400 });
  const sb = await userClient();
  const m = await loadMeeting(sb, id);
  if (!m) return NextResponse.json({ error: "not found" }, { status: 404 });
  const { data: s } = await sb.from("company_settings").select("timezone").eq("id", 1).single();
  const tz = s?.timezone ?? "America/Los_Angeles";
  const images = await loadSignatureImages(sb, m.signatures.map((x) => x.signature_path));
  const pdf = await buildSignInSheetPdf(meetingSheet(m, images, tz, new Date()), logoBytes());
  await logExport(adminClient(), [{ kind: "meeting_pdf", params: { meeting_id: id }, created_by: me.id }]);
  const name = meetingFileName(localDate(m.started_at, tz), m.crew, m.talk_number);
  return new NextResponse(Buffer.from(pdf), {
    headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}"`, "cache-control": "private, no-store" },
  });
}
