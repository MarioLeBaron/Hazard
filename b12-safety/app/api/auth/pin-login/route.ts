import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { userClient, homeFor, type Role } from "@/lib/supabase/server";
import { normalizePhone, phoneToAuthEmail, isValidPin } from "@/lib/auth/phone";
import { LOCK_MINUTES, MAX_ATTEMPTS } from "@/lib/auth/lockout";

export const runtime = "nodejs";

const Body = z.object({ phone: z.string().max(32), pin: z.string().max(8) });
// Compared when the phone is unknown, so response time doesn't reveal which phones exist.
const DUMMY_HASH = bcrypt.hashSync("0000-not-a-real-pin", 10);

type Fail = { ok: false; error: "bad_input" | "wrong" | "locked" | "server"; minutes?: number; left?: number };
const fail = (body: Fail, status: number) => NextResponse.json(body, { status });

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  const phone = parsed.success ? normalizePhone(parsed.data.phone) : null;
  if (!parsed.success || !phone || !isValidPin(parsed.data.pin)) return fail({ ok: false, error: "bad_input" }, 400);

  const admin = adminClient();
  const { data: profile } = await admin.from("profiles").select("id, role, active").eq("phone", phone).maybeSingle();
  const { data: pin } = profile
    ? await admin.from("auth_pins").select("pin_hash").eq("profile_id", profile.id).maybeSingle()
    : { data: null };

  if (!profile || !profile.active || !pin) {
    await bcrypt.compare(parsed.data.pin, DUMMY_HASH);
    return fail({ ok: false, error: "wrong" }, 401);
  }

  // Count the attempt FIRST, in one locked database step, so parallel guesses can't skip the lockout.
  const { data: att, error: attErr } = await admin
    .rpc("pin_attempt", { p_profile: profile.id, p_max: MAX_ATTEMPTS, p_lock_minutes: LOCK_MINUTES })
    .single<{ allowed: boolean; attempts: number; locked_until: string | null }>();
  if (attErr || !att) return fail({ ok: false, error: "server" }, 500);
  const minutes = (until: string | null) => Math.max(1, Math.ceil(((until ? Date.parse(until) : Date.now()) - Date.now()) / 60_000));
  if (!att.allowed) return fail({ ok: false, error: "locked", minutes: minutes(att.locked_until) }, 423);

  const ok = await bcrypt.compare(parsed.data.pin, pin.pin_hash);
  if (!ok) {
    if (att.locked_until) return fail({ ok: false, error: "locked", minutes: minutes(att.locked_until) }, 423);
    return fail({ ok: false, error: "wrong", left: MAX_ATTEMPTS - att.attempts }, 401);
  }
  const reset = await admin.from("auth_pins").update({ failed_attempts: 0, locked_until: null }).eq("profile_id", profile.id);
  if (reset.error) return fail({ ok: false, error: "server" }, 500);

  // PIN ok → mint a Supabase session without any password: one-time token, verified server-side.
  // Nothing is emailed (generateLink only returns the token).
  const link = await admin.auth.admin.generateLink({ type: "magiclink", email: phoneToAuthEmail(phone) });
  const tokenHash = link.data?.properties?.hashed_token;
  if (link.error || !tokenHash) return fail({ ok: false, error: "server" }, 500);
  const sb = await userClient(); // writes session cookies on this response
  const { error } = await sb.auth.verifyOtp({ type: "magiclink", token_hash: tokenHash });
  if (error) return fail({ ok: false, error: "server" }, 500);

  return NextResponse.json({ ok: true, role: profile.role, home: homeFor(profile.role as Role) });
}
