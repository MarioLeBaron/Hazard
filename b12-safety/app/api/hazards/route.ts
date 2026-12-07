import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { getMe, userClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

const MAX_PHOTO = 8 * 1024 * 1024;
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic" };

/** Hazard report (stub): note + optional photo + GPS → admin inbox. Online only. RLS: reporter = me, status new. */
export async function POST(req: Request) {
  const me = await getMe();
  if (!me) return NextResponse.json({ error: "login" }, { status: 401 });
  const fd = await req.formData().catch(() => null);
  if (!fd) return NextResponse.json({ error: "bad_input" }, { status: 400 });
  const note = String(fd.get("note") ?? "").trim();
  if (note.length < 3 || note.length > 2000) return NextResponse.json({ error: "short" }, { status: 400 });
  const num = (k: string) => { const v = Number(fd.get(k)); return fd.get(k) !== null && fd.get(k) !== "" && Number.isFinite(v) ? v : null; };
  let lat = num("lat"), lng = num("lng");
  if (lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180) { lat = null; lng = null; }

  const sb = await userClient();
  let photo_path: string | null = null;
  const photo = fd.get("photo");
  if (photo instanceof File && photo.size > 0) {
    if (photo.size > MAX_PHOTO) return NextResponse.json({ error: "too_big" }, { status: 413 });
    const ext = TYPES[photo.type];
    if (!ext) return NextResponse.json({ error: "bad_type" }, { status: 415 });
    photo_path = `${me.id}/${crypto.randomUUID()}.${ext}`;
    const up = await sb.storage.from("hazard-photos").upload(photo_path, new Uint8Array(await photo.arrayBuffer()), { contentType: photo.type, upsert: false });
    if (up.error) return NextResponse.json({ error: "upload", detail: up.error.message }, { status: 500 });
  }
  let jobsite_id: string | null = null;
  if (me.crew_id) {
    const { data: c } = await sb.from("crews").select("default_jobsite_id").eq("id", me.crew_id).maybeSingle();
    jobsite_id = c?.default_jobsite_id ?? null;
  }
  const r = await sb.from("hazard_reports").insert({
    reporter_id: me.id, note, photo_path, gps_lat: lat === null ? null : Number(lat.toFixed(6)), gps_lng: lng === null ? null : Number(lng.toFixed(6)), jobsite_id,
  }).select("id").single();
  if (r.error) return NextResponse.json({ error: "save", detail: r.error.message }, { status: 500 });
  return NextResponse.json({ ok: true, id: r.data.id });
}
