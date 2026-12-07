import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays, localDate } from "@/lib/workdays";
import type { ReportMeeting, ReportSig, WeekRecords } from "./types";

const TV = "tv:talk_versions(version, title_en:content->en->>title, title_es:content->es->>title, talk:talks!talk_versions_talk_id_fkey(number))";
const SIG_COLS = `id, mode, meeting_id, guest_name, is_guest, language, quiz_score, quiz_attempts, identity_method, signed_at, gps_lat, gps_lng,
  signature_path, signature_sha256, emp:profiles!signatures_employee_id_fkey(full_name, employee_number), crew:crews(name), ${TV}`;
const MEET_COLS = `id, language, started_at, ended_at, discussion_notes, gps_lat, gps_lng,
  crew:crews(name), jobsite:jobsites(name), foreman:profiles!meetings_foreman_id_fkey(full_name), ${TV}`;

type TvRow = { version: number; title_en: string; title_es: string; talk: { number: number } | null } | null;
type SigRow = {
  id: string; mode: "crew" | "individual"; meeting_id: string | null; guest_name: string | null; is_guest: boolean; language: "en" | "es";
  quiz_score: number | null; quiz_attempts: number; identity_method: string; signed_at: string; gps_lat: number | null; gps_lng: number | null;
  signature_path: string; signature_sha256: string; emp: { full_name: string; employee_number: string | null } | null; crew: { name: string } | null; tv: TvRow;
};
type MeetRow = {
  id: string; language: "en" | "es"; started_at: string; ended_at: string; discussion_notes: string | null; gps_lat: number | null; gps_lng: number | null;
  crew: { name: string } | null; jobsite: { name: string } | null; foreman: { full_name: string } | null; tv: TvRow;
};

const gps = (lat: number | null, lng: number | null) => (lat === null || lng === null ? null : `${lat},${lng}`);

function toSig(r: SigRow): ReportSig {
  return {
    id: r.id, mode: r.mode, meeting_id: r.meeting_id, name: r.emp?.full_name ?? r.guest_name ?? "?", is_guest: r.is_guest,
    employee_number: r.emp?.employee_number ?? null, crew: r.crew?.name ?? null, language: r.language, quiz_score: r.quiz_score,
    quiz_attempts: r.quiz_attempts, identity_method: r.identity_method, signed_at: r.signed_at, gps: gps(r.gps_lat, r.gps_lng),
    signature_path: r.signature_path, signature_sha256: r.signature_sha256,
    talk_number: r.tv?.talk?.number ?? 0, talk_version: r.tv?.version ?? 0, title_en: r.tv?.title_en ?? "", title_es: r.tv?.title_es ?? "",
  };
}
function toMeeting(m: MeetRow, sigs: ReportSig[]): ReportMeeting {
  return {
    id: m.id, crew: m.crew?.name ?? "?", jobsite: m.jobsite?.name ?? "?", foreman: m.foreman?.full_name ?? "?", language: m.language,
    started_at: m.started_at, ended_at: m.ended_at, notes: m.discussion_notes, gps: gps(m.gps_lat, m.gps_lng),
    talk_number: m.tv?.talk?.number ?? 0, talk_version: m.tv?.version ?? 0, title_en: m.tv?.title_en ?? "", title_es: m.tv?.title_es ?? "",
    signatures: sigs.sort((a, b) => a.signed_at.localeCompare(b.signed_at)),
  };
}

/** One meeting + its signatures. RLS applies (admin, or the crew's foreman). Null if not visible. */
export async function loadMeeting(sb: SupabaseClient, id: string): Promise<ReportMeeting | null> {
  const m = await sb.from("meetings").select(MEET_COLS).eq("id", id).maybeSingle();
  if (m.error) throw new Error(`meeting: ${m.error.message}`);
  if (!m.data) return null;
  const s = await sb.from("signatures").select(SIG_COLS).eq("meeting_id", id).order("signed_at");
  if (s.error) throw new Error(`signatures: ${s.error.message}`);
  return toMeeting(m.data as unknown as MeetRow, (s.data as unknown as SigRow[]).map(toSig));
}

/** Everything signed in a Mon–Sun week (company time zone). */
export async function loadWeek(sb: SupabaseClient, week: string, timezone: string): Promise<WeekRecords> {
  // wide UTC window, then exact filter by local date
  const from = `${addDays(week, -1)}T00:00:00Z`, to = `${addDays(week, 8)}T00:00:00Z`;
  const inWeek = (iso: string) => { const d = localDate(iso, timezone); return d >= week && d <= addDays(week, 6); };
  const [m, s] = await Promise.all([
    sb.from("meetings").select(MEET_COLS).gte("started_at", from).lt("started_at", to).order("started_at"),
    sb.from("signatures").select(SIG_COLS).gte("signed_at", from).lt("signed_at", to).order("signed_at"),
  ]);
  if (m.error) throw new Error(`meetings: ${m.error.message}`);
  if (s.error) throw new Error(`signatures: ${s.error.message}`);
  const sigs = (s.data as unknown as SigRow[]).map(toSig);
  const meetings = (m.data as unknown as MeetRow[]).filter((x) => inWeek(x.started_at));
  return {
    week, timezone,
    meetings: meetings.map((x) => toMeeting(x, sigs.filter((g) => g.meeting_id === x.id))),
    // crew signatures follow their meeting's week; individual ones go by their own date
    individual: sigs.filter((g) => g.mode === "individual" && inWeek(g.signed_at)),
  };
}

/** Signature PNGs keyed by path. Storage RLS applies to the client passed in. */
export async function loadSignatureImages(sb: SupabaseClient, paths: string[]): Promise<Map<string, Uint8Array>> {
  const out = new Map<string, Uint8Array>();
  const unique = [...new Set(paths)];
  for (let i = 0; i < unique.length; i += 8) {
    await Promise.all(unique.slice(i, i + 8).map(async (p) => {
      const r = await sb.storage.from("signatures").download(p);
      if (!r.error && r.data) out.set(p, new Uint8Array(await r.data.arrayBuffer()));
    }));
  }
  return out;
}
