import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { localDate, weekStart } from "@/lib/workdays";
import type { Me } from "@/lib/supabase/server";
import type { CrewBundle, WeekTalk } from "./types";
import { loadTalk } from "./bootstrap";

/** Everything the foreman's tablet needs to run meetings offline. Runs as the foreman (RLS applies). */
export async function buildCrewBundle(sb: SupabaseClient, me: Me, now = new Date()): Promise<CrewBundle> {
  const week = weekStart(localDate(now));
  const [{ data: crews }, { data: jobsites }, { data: release }, { data: talks }] = await Promise.all([
    sb.from("crews").select("id, name, default_jobsite_id").eq("foreman_id", me.id).eq("active", true).order("name"),
    sb.from("jobsites").select("id, name").eq("active", true).order("name"),
    sb.from("weekly_releases").select("week_start").eq("week_start", week).maybeSingle(),
    sb.from("talks").select("id, number, category, current_version_id, talk_versions!talk_versions_talk_id_fkey(id, content)").eq("active", true).order("number"),
  ]);
  const crewIds = (crews ?? []).map((c) => c.id);
  const { data: people } = crewIds.length
    ? await sb.from("profiles").select("id, full_name, preferred_language, crew_id").in("crew_id", crewIds).eq("active", true).order("full_name")
    : { data: [] as { id: string; full_name: string; preferred_language: "en" | "es"; crew_id: string }[] };

  const weekTalkIds = await Promise.all((crews ?? []).map(async (c) => (await sb.rpc("effective_talk", { p_week: week, p_crew: c.id })).data as string | null));
  const unique = [...new Set(weekTalkIds.filter((x): x is string => !!x))];
  const full = (await Promise.all(unique.map((id) => loadTalk(sb, id)))).filter((x): x is WeekTalk => !!x);

  type T = { id: string; number: number; category: string; current_version_id: string; talk_versions: { id: string; content: WeekTalk["content"] }[] };
  return {
    me: { id: me.id, full_name: me.full_name, role: me.role },
    week: { week_start: week, released: !!release },
    crews: (crews ?? []).map((c, i) => ({
      id: c.id, name: c.name, default_jobsite_id: c.default_jobsite_id, week_talk_id: weekTalkIds[i],
      roster: (people ?? []).filter((p) => p.crew_id === c.id).map((p) => ({ id: p.id, full_name: p.full_name, preferred_language: p.preferred_language })),
    })),
    jobsites: jobsites ?? [],
    talks: full,
    library: ((talks ?? []) as unknown as T[]).flatMap((t) => {
      const v = t.talk_versions.find((x) => x.id === t.current_version_id);
      return v ? [{ talk_id: t.id, number: t.number, category: t.category, title: { en: v.content.en.title, es: v.content.es.title } }] : [];
    }),
    server_time: now.toISOString(),
  };
}
