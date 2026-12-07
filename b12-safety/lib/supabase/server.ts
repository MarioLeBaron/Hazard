import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Supabase client bound to the signed-in user's session cookies.
 * RLS applies: use this for anything the user does (sign, read own data).
 */
export async function userClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: cookies are read-only there; proxy.ts refreshes them.
        }
      },
    },
  });
}

export type Role = "employee" | "foreman" | "admin";
export type Me = { id: string; full_name: string; role: Role; crew_id: string | null; preferred_language: "en" | "es" };

/** Current user's profile, or null if not signed in / inactive. */
export async function getMe(): Promise<Me | null> {
  const sb = await userClient();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const { data } = await sb.from("profiles").select("id, full_name, role, crew_id, preferred_language, active").eq("id", user.id).maybeSingle();
  if (!data || !data.active) return null;
  return { id: data.id, full_name: data.full_name, role: data.role, crew_id: data.crew_id, preferred_language: data.preferred_language };
}

export const homeFor = (role: Role) => (role === "admin" ? "/admin" : role === "foreman" ? "/crew" : "/home");
