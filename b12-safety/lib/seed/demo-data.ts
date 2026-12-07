import type { SupabaseClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import { phoneToAuthEmail } from "../auth/phone";
import { isWorkingDay, localDate, weekStart } from "../workdays";
import { fakeSignaturePng } from "./png";

/** TEST DATA ONLY. Phones use the reserved 555-01XX range. */
export const DEMO = {
  jobsites: [
    { id: "10000000-0000-4000-8000-000000000001", name: "Fresno Medical Office – TI", address: "Fresno, CA (demo)", lat: 36.7378, lng: -119.7871 },
    { id: "10000000-0000-4000-8000-000000000002", name: "Clovis Elementary – Modernization", address: "Clovis, CA (demo)", lat: 36.8252, lng: -119.7029 },
  ],
  crews: [
    { id: "20000000-0000-4000-8000-00000000000a", name: "Crew A – Framing", jobsite: 0 },
    { id: "20000000-0000-4000-8000-00000000000b", name: "Crew B – Board & Tape", jobsite: 1 },
  ],
  people: [
    { key: "admin", name: "Laura Méndez (Safety Manager)", phone: "+15595550100", pin: "0000", role: "admin", crew: null, lang: "en" },
    { key: "foreman", name: "Ramón Torres", phone: "+15595550101", pin: "1111", role: "foreman", crew: null, lang: "es" },
    { key: "a1", name: "José Hernández", phone: "+15595550111", pin: "2001", role: "employee", crew: 0, lang: "es" },
    { key: "a2", name: "Mike Johnson", phone: "+15595550112", pin: "2002", role: "employee", crew: 0, lang: "en" },
    { key: "a3", name: "Luis García", phone: "+15595550113", pin: "2003", role: "employee", crew: 0, lang: "es" },
    { key: "b1", name: "Carlos Ramírez", phone: "+15595550114", pin: "2004", role: "employee", crew: 1, lang: "es" },
    { key: "b2", name: "Dave Miller", phone: "+15595550115", pin: "2005", role: "employee", crew: 1, lang: "en" },
    { key: "b3", name: "Juan Pérez", phone: "+15595550116", pin: "2006", role: "employee", crew: 1, lang: "es" },
  ],
} as const;

/** Common construction holidays (edit in admin). Observed dates for weekend holidays. */
export const DEFAULT_HOLIDAYS = [
  ["2026-12-25", "Christmas Day", "Navidad"],
  ["2027-01-01", "New Year's Day", "Año Nuevo"],
  ["2027-05-31", "Memorial Day", "Memorial Day (Día de los Caídos)"],
  ["2027-07-05", "Independence Day (observed)", "Día de la Independencia (observado)"],
  ["2027-09-06", "Labor Day", "Día del Trabajo"],
  ["2027-11-25", "Thanksgiving", "Día de Acción de Gracias"],
  ["2027-11-26", "Day after Thanksgiving", "Día después de Acción de Gracias"],
  ["2027-12-24", "Christmas Day (observed)", "Navidad (observado)"],
] as const;

const id = (prefix: string, n: number) => `${prefix}-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** The working day `n` working days before `from` (n=0 → from itself if working). */
function workingDayBack(from: string, n: number, holidays: Set<string>): string {
  let d = new Date(`${from}T00:00:00Z`);
  const iso = () => d.toISOString().slice(0, 10);
  while (!isWorkingDay(iso(), holidays)) d.setUTCDate(d.getUTCDate() - 1);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() - 1);
    if (isWorkingDay(iso(), holidays)) left--;
  }
  return iso();
}

async function ensureAuthUser(sb: SupabaseClient, email: string, phone: string): Promise<string> {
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

const must = <T>(r: { error: { message: string } | null; data?: T }, what: string) => {
  if (r.error) throw new Error(`${what}: ${r.error.message}`);
  return r.data as T;
};

/**
 * Loads demo people/crews/jobsites/holidays + ~3 weeks of history so the dashboard shows
 * Crew A = green (met this week) and Crew B = red (no meeting for > 10 working days).
 * Requires talks to be loaded first. Safe to re-run (fixed IDs, ON CONFLICT DO NOTHING for records).
 */
export async function loadDemoData(sb: SupabaseClient, now = new Date()) {
  const tz = "America/Los_Angeles";
  must(await sb.from("holidays").upsert(DEFAULT_HOLIDAYS.map(([date, name_en, name_es]) => ({ date, name_en, name_es }))), "holidays");
  const holidays = new Set<string>(DEFAULT_HOLIDAYS.map((h) => h[0]));

  must(await sb.from("jobsites").upsert([...DEMO.jobsites]), "jobsites");

  const uid: Record<string, string> = {};
  for (const p of DEMO.people) uid[p.key] = await ensureAuthUser(sb, phoneToAuthEmail(p.phone), p.phone);

  must(await sb.from("profiles").upsert(DEMO.people.map((p) => ({
    id: uid[p.key], full_name: p.name, phone: p.phone, role: p.role, preferred_language: p.lang, active: true,
  }))), "profiles");
  must(await sb.from("crews").upsert(DEMO.crews.map((c) => ({
    id: c.id, name: c.name, foreman_id: uid.foreman, default_jobsite_id: DEMO.jobsites[c.jobsite].id, active: true,
  }))), "crews");
  for (const p of DEMO.people) {
    if (p.crew !== null) must(await sb.from("profiles").update({ crew_id: DEMO.crews[p.crew].id }).eq("id", uid[p.key]), "profile crew");
  }
  must(await sb.from("auth_pins").upsert(DEMO.people.map((p) => ({
    profile_id: uid[p.key], pin_hash: bcrypt.hashSync(p.pin, 10), failed_attempts: 0, locked_until: null,
  }))), "pins");

  // talks 1..4 rotate over the last 4 weeks
  const { data: talks } = await sb.from("talks").select("id, number, current_version_id").lte("number", 4).order("number");
  if (!talks || talks.length < 4) throw new Error("Load talks first (need talks 1–4).");
  const today = localDate(now, tz);
  const thisMonday = weekStart(today);
  const monday = (weeksAgo: number) => {
    const d = new Date(`${thisMonday}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() - 7 * weeksAgo);
    return d.toISOString().slice(0, 10);
  };
  must(await sb.from("company_settings").update({ rotation_start_week: monday(3) }).eq("id", 1), "settings");
  for (let w = 3; w >= 0; w--) {
    const talk = talks[3 - w];
    must(await sb.from("talk_assignments").upsert(
      { id: id("30000000", 10 + w), week_start: monday(w), talk_id: talk.id, source: "auto" },
      { onConflict: "id", ignoreDuplicates: true }), "assignment");
    must(await sb.from("weekly_releases").upsert(
      { week_start: monday(w), sent_by: uid.admin, note_en: "Demo week", note_es: "Semana de prueba" },
      { onConflict: "week_start", ignoreDuplicates: true }), "release");
  }
  const versionForWeekOf = (date: string) => {
    const wk = weekStart(date);
    const w = [0, 1, 2, 3].find((i) => monday(i) === wk) ?? 3;
    return talks[3 - w].current_version_id as string;
  };

  // meetings: Crew A → 1 and 6 working days ago (green). Crew B → 12 and 17 working days ago (red).
  const plan = [
    { crew: 0, back: 6, absent: [] as string[], guest: null as string | null },
    { crew: 0, back: 1, absent: ["a3"], guest: "Pedro (temp – labor agency)" },
    { crew: 1, back: 17, absent: [], guest: null },
    { crew: 1, back: 12, absent: ["b2"], guest: null },
  ];
  let n = 0;
  let sigs = 0;
  for (const m of plan) {
    n++;
    const date = workingDayBack(today, m.back, holidays);
    const crew = DEMO.crews[m.crew];
    const site = DEMO.jobsites[crew.jobsite];
    const meetingId = id("40000000", n);
    const tv = versionForWeekOf(date);
    // 7:00 am PT ≈ 15:00Z (14:00Z in summer) — close enough for demo data
    const start = new Date(`${date}T15:00:00Z`);
    must(await sb.from("meetings").upsert({
      id: meetingId, talk_version_id: tv, crew_id: crew.id, jobsite_id: site.id, foreman_id: uid.foreman, language: "es",
      started_at: start.toISOString(), ended_at: new Date(start.getTime() + 15 * 60000).toISOString(),
      gps_lat: site.lat, gps_lng: site.lng, gps_accuracy_m: 12, device_info: { demo: true, device: "Foreman tablet" },
      discussion_notes: "Demo: cords across the hallway by the elevator.", submitted_by: uid.foreman,
    }, { onConflict: "id", ignoreDuplicates: true }), "meeting");

    const attendees: { employee_id?: string; guest_name?: string; lang: "en" | "es" }[] = DEMO.people
      .filter((p) => p.crew === m.crew && !m.absent.includes(p.key))
      .map((p) => ({ employee_id: uid[p.key], lang: p.lang }));
    if (m.guest) attendees.push({ guest_name: m.guest, lang: "es" });
    let k = 0;
    for (const a of attendees) {
      k++;
      const sigId = id("50000000", n * 100 + k);
      const png = fakeSignaturePng(n * 100 + k);
      const path = `demo/${sigId}.png`;
      const up = await sb.storage.from("signatures").upload(path, png, { contentType: "image/png", upsert: false });
      if (up.error && !/exists|duplicate/i.test(up.error.message)) throw new Error(`upload: ${up.error.message}`);
      must(await sb.from("signatures").upsert({
        id: sigId, mode: "crew", meeting_id: meetingId, employee_id: a.employee_id ?? null, guest_name: a.guest_name ?? null,
        talk_version_id: tv, language: a.lang, signature_path: path,
        signature_sha256: crypto.createHash("sha256").update(png).digest("hex"),
        signed_at: new Date(start.getTime() + (5 + k) * 60000).toISOString(),
        gps_lat: site.lat, gps_lng: site.lng, gps_accuracy_m: 12, device_info: { demo: true, device: "Foreman tablet" },
        identity_method: a.guest_name ? "guest" : "crew_name_tap", submitted_by: uid.foreman,
      }, { onConflict: "id", ignoreDuplicates: true }), "crew signature");
      sigs++;
    }
  }
  return { people: DEMO.people.length, meetings: plan.length, signatures: sigs };
}
