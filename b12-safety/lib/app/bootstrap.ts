import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { localDate, weekStart } from "@/lib/workdays";
import { videoPath } from "@/lib/content/schema";
import type { Me } from "@/lib/supabase/server";
import type { Bootstrap, WeekTalk } from "./types";

export function publicVideoUrl(number: number, slug: string, lang: "en" | "es"): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/videos/${videoPath({ number, slug }, lang)}`;
}

/** Current version of one talk, in the shape the phone/tablet caches. */
export async function loadTalk(sb: SupabaseClient, talkId: string): Promise<WeekTalk | null> {
  const { data: t } = await sb.from("talks")
    .select("id, number, slug, category, current_version_id, talk_versions!talk_versions_talk_id_fkey(id, version, cal_osha_refs, content, quiz_key)")
    .eq("id", talkId).maybeSingle();
  const v = (t?.talk_versions as { id: string; version: number; cal_osha_refs: string[]; content: WeekTalk["content"]; quiz_key: number[] }[] | undefined)
    ?.find((x) => x.id === t?.current_version_id);
  if (!t || !v) return null;
  return {
    version_id: v.id, talk_id: t.id, number: t.number, slug: t.slug, category: t.category, version: v.version,
    refs: v.cal_osha_refs, content: v.content, quiz_key: v.quiz_key,
    video: { en: publicVideoUrl(t.number, t.slug, "en"), es: publicVideoUrl(t.number, t.slug, "es") },
  };
}

/** Builds the employee's offline bundle. Runs as the user (RLS hides unreleased weeks). */
export async function buildBootstrap(sb: SupabaseClient, me: Me, now = new Date()): Promise<Bootstrap> {
  const week = weekStart(localDate(now));
  const [{ data: crew }, { data: release }, { data: talkId }] = await Promise.all([
    me.crew_id ? sb.from("crews").select("name").eq("id", me.crew_id).maybeSingle() : Promise.resolve({ data: null }),
    sb.from("weekly_releases").select("note_en, note_es").eq("week_start", week).maybeSingle(),
    sb.rpc("effective_talk", { p_week: week, p_crew: me.crew_id }),
  ]);

  const talk = release && talkId ? await loadTalk(sb, talkId as string) : null;

  const { data: sigs } = await sb.from("signatures")
    .select("id, signed_at, mode, talk_versions(talk_id, content, talks!talk_versions_talk_id_fkey(number))")
    .eq("employee_id", me.id).order("signed_at", { ascending: false }).limit(20);

  type SigRow = { id: string; signed_at: string; mode: "individual" | "crew"; talk_versions: { talk_id: string; content: WeekTalk["content"]; talks: { number: number } | null } | null };
  const rows = (sigs ?? []) as unknown as SigRow[];
  return {
    me: { id: me.id, full_name: me.full_name, role: me.role, crew_id: me.crew_id, crew_name: crew?.name ?? null, preferred_language: me.preferred_language },
    week: { week_start: week, released: !!release, note: { en: release?.note_en ?? null, es: release?.note_es ?? null } },
    talk,
    signed_this_week: !!talk && rows.some((r) => r.talk_versions?.talk_id === talk!.talk_id && weekStart(localDate(r.signed_at)) === week),
    history: rows.map((r) => ({
      id: r.id, signed_at: r.signed_at, mode: r.mode,
      number: r.talk_versions?.talks?.number ?? null,
      title: r.talk_versions ? { en: r.talk_versions.content.en.title, es: r.talk_versions.content.es.title } : null,
    })),
    server_time: now.toISOString(),
  };
}
