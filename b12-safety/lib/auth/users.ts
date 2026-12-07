import type { SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

const randomPassword = () => crypto.randomBytes(24).toString("base64url");

async function findAuthUser(sb: SupabaseClient, email: string) {
  for (let page = 1; page < 50; page++) {
    const { data: list, error } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = list.users.find((x) => x.email === email);
    if (u) return u;
    if (list.users.length < 200) break;
  }
  return null;
}

/**
 * Create the Supabase Auth user behind a phone login. Service-role client only.
 *
 * Safety: if an auth user with that email already exists but has NO profile, someone may have
 * pre-registered it (public sign-up) with a password they know. It is deleted and created fresh.
 * If it already has a profile, this refuses, unless `adopt` is set (demo seed re-runs): then the
 * password is replaced with a random one so nobody can keep using an old password.
 */
export async function ensureAuthUser(sb: SupabaseClient, email: string, phone: string, opts: { adopt?: boolean } = {}): Promise<string> {
  const create = () => sb.auth.admin.createUser({ email, email_confirm: true, password: randomPassword(), user_metadata: { phone } });
  const first = await create();
  if (first.data?.user) return first.data.user.id;
  if (first.error && !/already|exists|registered/i.test(first.error.message)) throw first.error;

  const existing = await findAuthUser(sb, email);
  if (!existing) throw new Error(`Could not create or find auth user ${email}`);
  const { data: profile, error: pe } = await sb.from("profiles").select("id").eq("id", existing.id).maybeSingle();
  if (pe) throw new Error(pe.message);

  if (profile) {
    if (!opts.adopt) throw new Error("A login for this phone already exists");
    const u = await sb.auth.admin.updateUserById(existing.id, { password: randomPassword() });
    if (u.error) throw u.error;
    return existing.id;
  }
  const del = await sb.auth.admin.deleteUser(existing.id);
  if (del.error) throw del.error;
  const again = await create();
  if (!again.data?.user) throw again.error ?? new Error(`Could not create auth user ${email}`);
  return again.data.user.id;
}
