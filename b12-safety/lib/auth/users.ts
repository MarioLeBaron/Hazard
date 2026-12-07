import type { SupabaseClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

/** Create the Supabase Auth user behind a phone login (or find it if it already exists). Service-role client only. */
export async function ensureAuthUser(sb: SupabaseClient, email: string, phone: string): Promise<string> {
  const { data, error } = await sb.auth.admin.createUser({
    email, email_confirm: true, password: crypto.randomBytes(24).toString("base64url"), user_metadata: { phone },
  });
  if (data?.user) return data.user.id;
  if (error && !/already|exists|registered/i.test(error.message)) throw error;
  for (let page = 1; page < 50; page++) {
    const { data: list, error: e } = await sb.auth.admin.listUsers({ page, perPage: 200 });
    if (e) throw e;
    const u = list.users.find((x) => x.email === email);
    if (u) return u.id;
    if (list.users.length < 200) break;
  }
  throw new Error(`Could not create or find auth user ${email}`);
}
