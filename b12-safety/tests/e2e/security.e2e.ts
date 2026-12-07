import crypto from "node:crypto";
import { describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { admin, apiSession, makeEmployee } from "./helpers";
import { phoneToAuthEmail } from "@/lib/auth/phone";
import { fakeSignaturePng } from "@/lib/seed/png";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

/** A real user session straight against Supabase (what someone with the app's public key could do). */
async function directClient(phone: string) {
  const link = await admin().auth.admin.generateLink({ type: "magiclink", email: phoneToAuthEmail(phone) });
  const sb = createClient(URL, ANON, { auth: { persistSession: false } });
  const { error } = await sb.auth.verifyOtp({ type: "magiclink", token_hash: link.data.properties!.hashed_token });
  if (error) throw error;
  return sb;
}

describe("security review fixes", () => {
  it("30 wrong PINs at once can't get past the 5-try lockout", async () => {
    const e = await makeEmployee();
    const wrong = e.pin === "1111" ? "2222" : "1111";
    const res = await Promise.all(Array.from({ length: 30 }, () => apiSession().login(e.phone, wrong)));
    const statuses = res.map((r) => r.status);
    expect(statuses.filter((s) => s === 401).length).toBeLessThanOrEqual(4);
    expect(statuses.filter((s) => s === 423).length).toBeGreaterThanOrEqual(26);
    const { data } = await admin().from("auth_pins").select("failed_attempts, locked_until").eq("profile_id", e.id).single();
    expect(data!.failed_attempts).toBe(5);
    expect(await (await apiSession().login(e.phone, e.pin)).status).toBe(423);
  });

  it("public sign-up is off (logins are made by the app only)", async () => {
    const sb = createClient(URL, ANON, { auth: { persistSession: false } });
    const { data, error } = await sb.auth.signUp({ email: `e2e-${crypto.randomUUID()}@phone.b12safety.invalid`, password: "whatever-123456" });
    expect(error).not.toBeNull();
    expect(data.user).toBeNull();
  });

  it("writing a signature straight to the database (skipping /api/sync) is refused without a stored image", async () => {
    const e = await makeEmployee();
    const sb = await directClient(e.phone);
    const { data: tv } = await admin().from("talks").select("current_version_id").eq("number", 1).single();
    const { data: ver } = await admin().from("talk_versions").select("quiz_key").eq("id", tv!.current_version_id).single();
    const key = ver!.quiz_key as number[];
    const id = crypto.randomUUID();
    const d = new Date();
    const path = `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${id}.png`;
    const png = fakeSignaturePng(crypto.randomInt(1e6));
    const { error } = await sb.from("signatures").insert({
      id, mode: "individual", employee_id: e.id, talk_version_id: tv!.current_version_id, language: "en",
      quiz_answers: key, signature_path: path, signature_sha256: crypto.createHash("sha256").update(png).digest("hex"),
      signed_at: d.toISOString(), identity_method: "pin_session",
    });
    expect(error?.message).toMatch(/signature_image_missing/);
    // and workers can't upload into the signatures bucket themselves
    const up = await sb.storage.from("signatures").upload(path, png, { contentType: "image/png" });
    expect(up.error).not.toBeNull();
  });

  it("pin_attempt can't be called with the public key", async () => {
    const e = await makeEmployee();
    const sb = await directClient(e.phone);
    const { error } = await sb.rpc("pin_attempt", { p_profile: e.id });
    expect(error).not.toBeNull();
  });
});
