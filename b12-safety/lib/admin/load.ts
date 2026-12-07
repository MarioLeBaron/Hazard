import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { computeDashboard, type DashRaw } from "./dashboard";

const must = <T>(r: { data: T | null; error: { message: string } | null }, what: string): T => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return (r.data ?? []) as T;
};

export type Settings = {
  company_name: string; timezone: string; rotation_start_week: string; crew_pin_required: boolean;
  overdue_amber_days: number; overdue_red_days: number; drive_folder_id: string | null;
};

export async function loadSettings(sb: SupabaseClient): Promise<Settings> {
  const r = await sb.from("company_settings")
    .select("company_name, timezone, rotation_start_week, crew_pin_required, overdue_amber_days, overdue_red_days, drive_folder_id")
    .eq("id", 1).single();
  if (r.error) throw new Error(`settings: ${r.error.message}`);
  return r.data as Settings;
}

/** Everything the dashboard shows. Uses the admin's own session (RLS: admin sees all). */
export async function loadDashboard(sb: SupabaseClient, now = new Date()) {
  const since = new Date(now.getTime() - 60 * 86_400_000).toISOString();
  const [settings, holidays, crews, crewDays, people, meetings, sigs, hazards] = await Promise.all([
    loadSettings(sb),
    sb.from("holidays").select("date"),
    sb.from("crews").select("id, name, foreman:profiles!crews_foreman_fk(full_name), jobsite:jobsites(name)").eq("active", true),
    sb.from("crew_days").select("crew_id, date, worked"),
    sb.from("profiles").select("id, full_name, role, crew_id, phone").eq("active", true),
    // newest meeting per crew is all the clock needs; 90 days covers it unless a crew is far overdue (then "none in 90 days")
    sb.from("meetings").select("id, crew_id, foreman_id, started_at, tv:talk_versions(talk:talks!talk_versions_talk_id_fkey(number))")
      .gte("started_at", new Date(now.getTime() - 90 * 86_400_000).toISOString()).order("started_at", { ascending: false }),
    sb.from("signatures").select("employee_id, signed_at, mode, quiz_attempts, meeting_id").gte("signed_at", since),
    sb.from("hazard_reports").select("id", { count: "exact", head: true }).eq("status", "new"),
  ]);
  type CrewRow = { id: string; name: string; foreman: { full_name: string } | null; jobsite: { name: string } | null };
  type MeetRow = { id: string; crew_id: string; foreman_id: string; started_at: string; tv: { talk: { number: number } | null } | null };
  const raw: DashRaw = {
    settings,
    holidays: must(holidays, "holidays").map((h: { date: string }) => h.date),
    crews: (must(crews, "crews") as unknown as CrewRow[]).map((c) => ({
      id: c.id, name: c.name, foreman_name: c.foreman?.full_name ?? null, jobsite_name: c.jobsite?.name ?? null,
    })),
    crewDays: must(crewDays, "crew_days"),
    people: must(people, "profiles"),
    meetings: (must(meetings, "meetings") as unknown as MeetRow[]).map((m) => ({
      id: m.id, crew_id: m.crew_id, foreman_id: m.foreman_id, started_at: m.started_at, talk_number: m.tv?.talk?.number ?? null,
    })),
    signatures: must(sigs, "signatures"),
    openHazards: hazards.count ?? 0,
  };
  return { settings, dash: computeDashboard(raw, now) };
}

import type { AssignmentRow, TalkLite } from "./week";
import { computeWeekPlan } from "./week";

export async function loadTalksLite(sb: SupabaseClient): Promise<TalkLite[]> {
  const r = await sb.from("talks")
    .select("id, number, v:talk_versions!talks_current_version_fk(title_en:content->en->>title, title_es:content->es->>title)")
    .eq("active", true).order("number");
  type Row = { id: string; number: number; v: { title_en: string; title_es: string } | null };
  return (must(r, "talks") as unknown as Row[]).map((t) => ({ id: t.id, number: t.number, title_en: t.v?.title_en ?? `#${t.number}`, title_es: t.v?.title_es ?? `#${t.number}` }));
}

export async function loadWeekPlan(sb: SupabaseClient, week: string) {
  const [settings, talks, assignments, crews, release] = await Promise.all([
    loadSettings(sb),
    loadTalksLite(sb),
    sb.from("talk_assignments").select("week_start, crew_id, talk_id, source, reason, created_at").eq("week_start", week),
    sb.from("crews").select("id, name").eq("active", true).order("name"),
    sb.from("weekly_releases").select("sent_at, note_en, note_es, by:profiles!weekly_releases_sent_by_fkey(full_name)").eq("week_start", week).maybeSingle(),
  ]);
  if (release.error) throw new Error(`release: ${release.error.message}`);
  const rel = release.data as unknown as { sent_at: string; note_en: string | null; note_es: string | null; by: { full_name: string } | null } | null;
  const plan = computeWeekPlan({
    week,
    rotationStart: settings.rotation_start_week,
    talks,
    assignments: must(assignments, "assignments") as AssignmentRow[],
    crews: must(crews, "crews"),
    release: rel ? { at: rel.sent_at, by: rel.by?.full_name ?? null, note_en: rel.note_en, note_es: rel.note_es } : null,
  });
  return { settings, talks, plan };
}
