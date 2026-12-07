import "server-only";
import { redirect } from "next/navigation";
import { getMe, homeFor } from "@/lib/supabase/server";
import { getLang } from "@/lib/i18n/server";
import { ADMIN_DICT } from "@/lib/i18n/admin";

/** Admin pages + actions: signed-in, active, role admin. Others go to their own home. */
export async function requireAdmin() {
  const me = await getMe();
  if (!me) redirect("/login");
  if (me.role !== "admin") redirect(homeFor(me.role));
  return me;
}

export async function adminDict() {
  const lang = await getLang();
  return { lang, a: ADMIN_DICT[lang] };
}

/** (559) 555-0111 for US numbers, else E.164 as is. */
export function fmtPhone(e164: string): string {
  const m = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return m ? `(${m[1]}) ${m[2]}-${m[3]}` : e164;
}
