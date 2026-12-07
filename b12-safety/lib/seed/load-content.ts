import type { SupabaseClient } from "@supabase/supabase-js";
import type { TalkFile } from "../content/schema";

/**
 * Upserts talks and inserts any talk version not yet in the DB, then points talks.current_version_id at it.
 * Safe to run again: existing versions are never changed (they're append-only).
 */
export async function loadContent(sb: SupabaseClient, talks: TalkFile[]) {
  let newVersions = 0;
  for (const t of talks) {
    const { data: talk, error: e1 } = await sb
      .from("talks")
      .upsert({ number: t.number, slug: t.slug, category: t.category, active: true }, { onConflict: "number" })
      .select("id")
      .single();
    if (e1) throw new Error(`talk ${t.number}: ${e1.message}`);

    const { data: existing, error: e2 } = await sb
      .from("talk_versions").select("id").eq("talk_id", talk.id).eq("version", t.version).maybeSingle();
    if (e2) throw new Error(`talk ${t.number}: ${e2.message}`);

    let versionId = existing?.id as string | undefined;
    if (!versionId) {
      const { data: v, error: e3 } = await sb
        .from("talk_versions")
        .insert({
          talk_id: talk.id, version: t.version, cal_osha_refs: t.cal_osha_refs, review_notes: t.review_notes,
          quiz_key: t.quiz_key, content: { en: t.en, es: t.es },
        })
        .select("id").single();
      if (e3) throw new Error(`talk ${t.number} v${t.version}: ${e3.message}`);
      versionId = v.id;
      newVersions++;
    }
    const { error: e4 } = await sb.from("talks").update({ current_version_id: versionId }).eq("id", talk.id);
    if (e4) throw new Error(`talk ${t.number}: ${e4.message}`);
  }
  return { talks: talks.length, newVersions };
}
