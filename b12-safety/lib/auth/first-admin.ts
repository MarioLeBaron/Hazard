import type { SupabaseClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import { normalizePhone, phoneToAuthEmail } from "./phone";
import { ensureAuthUser } from "./users";
import { randomPin } from "../admin/pin";

/**
 * Creates (or promotes) a Safety Manager login from the /setup page, so a real rollout
 * doesn't need the demo data. Returns a new one-time PIN. Service-role client only.
 */
export async function createOrPromoteAdmin(sb: SupabaseClient, fullName: string, phoneInput: string) {
  const name = fullName.trim();
  const phone = normalizePhone(phoneInput);
  if (!name) throw new Error("Name is required");
  if (!phone) throw new Error("Phone number not valid (use 10 digits)");
  const { data: existing, error: e1 } = await sb.from("profiles").select("id").eq("phone", phone).maybeSingle();
  if (e1) throw new Error(e1.message);
  let id = existing?.id as string | undefined;
  if (id) {
    const u = await sb.from("profiles").update({ role: "admin", active: true, full_name: name }).eq("id", id);
    if (u.error) throw new Error(u.error.message);
    const b = await sb.auth.admin.updateUserById(id, { ban_duration: "none" }); // undo a past deactivation
    if (b.error) throw new Error(b.error.message);
  } else {
    id = await ensureAuthUser(sb, phoneToAuthEmail(phone), phone);
    const p = await sb.from("profiles").insert({ id, full_name: name, phone, role: "admin", preferred_language: "en", active: true });
    if (p.error) throw new Error(p.error.message);
  }
  const pin = randomPin();
  const a = await sb.from("auth_pins").upsert({ profile_id: id, pin_hash: await bcrypt.hash(pin, 10), failed_attempts: 0, locked_until: null, must_change: false, updated_at: new Date().toISOString() });
  if (a.error) throw new Error(a.error.message);
  return { name, phone, pin, promoted: !!existing };
}
