import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { adminClient } from "@/lib/supabase/admin";
import { readTalkFiles } from "@/lib/content/load-files";
import { loadContent } from "@/lib/seed/load-content";
import { loadDemoData } from "@/lib/seed/demo-data";

export const runtime = "nodejs";
export const maxDuration = 60;

/**
 * One-time setup from the browser (no terminal needed).
 * POST { step: "content" | "demo" } with header x-setup-token = SETUP_TOKEN env var.
 * Disabled when SETUP_TOKEN is not set.
 */
export async function POST(req: Request) {
  const expected = process.env.SETUP_TOKEN;
  const got = req.headers.get("x-setup-token") ?? "";
  if (!expected || expected.length < 12) {
    return NextResponse.json({ ok: false, error: "Setup is disabled (SETUP_TOKEN not set or shorter than 12 characters)." }, { status: 403 });
  }
  const a = Buffer.from(got), b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return NextResponse.json({ ok: false, error: "Wrong setup token." }, { status: 401 });
  }
  const { step } = (await req.json().catch(() => ({}))) as { step?: string };
  try {
    const sb = adminClient();
    if (step === "content") return NextResponse.json({ ok: true, result: await loadContent(sb, readTalkFiles()) });
    if (step === "demo") return NextResponse.json({ ok: true, result: await loadDemoData(sb) });
    return NextResponse.json({ ok: false, error: "Unknown step" }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ ok: false, error: (e as Error).message }, { status: 500 });
  }
}
