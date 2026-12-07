"use server";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { adminClient } from "@/lib/supabase/admin";
import { userClient } from "@/lib/supabase/server";
import { adminDict, requireAdmin } from "@/lib/admin/guard";
import { loadWeekPlan } from "@/lib/admin/load";
import { normalizePhone, phoneToAuthEmail } from "@/lib/auth/phone";
import { ensureAuthUser } from "@/lib/auth/users";
import { randomPin } from "@/lib/admin/pin";

export type ActionState = { ok?: string; err?: string; pin?: string; at?: number } | null;

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const opt = (fd: FormData, k: string) => str(fd, k) || null;
const isMonday = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(`${d}T00:00:00Z`).getUTCDay() === 1;
const isDate = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d));
const ROLES = ["employee", "foreman", "admin"] as const;
const role = (v: string) => (ROLES as readonly string[]).includes(v) ? (v as (typeof ROLES)[number]) : "employee";
const lang = (v: string) => (v === "es" ? "es" : "en");

async function ctx() {
  const me = await requireAdmin();
  const { a } = await adminDict();
  return { me, a, sb: await userClient() };
}
const done = (ok: string, extra: Partial<NonNullable<ActionState>> = {}): ActionState => ({ ok, at: Date.now(), ...extra });
const bad = (err: string): ActionState => ({ err, at: Date.now() });

// ---------------------------------------------------------------- weekly talk
export async function chooseCompanyTalk(_: ActionState, fd: FormData): Promise<ActionState> {
  const { me, a, sb } = await ctx();
  const week = str(fd, "week"), talk_id = str(fd, "talk_id"), reason = opt(fd, "reason");
  if (!isMonday(week)) return bad(a.errMonday);
  const { plan } = await loadWeekPlan(sb, week);
  const isProposal = plan.proposal?.id === talk_id;
  if (!isProposal && !reason) return bad(a.errReason);
  const r = await sb.from("talk_assignments").insert({
    week_start: week, crew_id: null, talk_id, source: isProposal && !reason ? "auto" : "override", reason, created_by: me.id,
  });
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.saved);
}

export async function chooseCrewTalk(_: ActionState, fd: FormData): Promise<ActionState> {
  const { me, a, sb } = await ctx();
  const week = str(fd, "week"), crew_id = str(fd, "crew_id"), talk_id = str(fd, "talk_id"), reason = opt(fd, "reason");
  if (!isMonday(week)) return bad(a.errMonday);
  if (!reason) return bad(a.errReason);
  const r = await sb.from("talk_assignments").insert({ week_start: week, crew_id, talk_id, source: "override", reason, created_by: me.id });
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.saved);
}

export async function sendWeek(_: ActionState, fd: FormData): Promise<ActionState> {
  const { me, a, sb } = await ctx();
  const week = str(fd, "week");
  if (!isMonday(week)) return bad(a.errMonday);
  const { plan } = await loadWeekPlan(sb, week);
  if (plan.sent) return bad(a.errAlreadySent);
  if (!plan.company) {
    if (!plan.proposal) return bad(a.errGeneric + "no talk");
    const r = await sb.from("talk_assignments").insert({ week_start: week, crew_id: null, talk_id: plan.proposal.id, source: "auto", created_by: me.id });
    if (r.error) return bad(a.errGeneric + r.error.message);
  }
  const r = await sb.from("weekly_releases").insert({ week_start: week, sent_by: me.id, note_en: opt(fd, "note_en"), note_es: opt(fd, "note_es") });
  if (r.error) return bad(r.error.code === "23505" ? a.errAlreadySent : a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.okSent);
}

// ---------------------------------------------------------------- people
async function setPin(profileId: string): Promise<string> {
  const pin = randomPin();
  const r = await adminClient().from("auth_pins").upsert({
    profile_id: profileId, pin_hash: await bcrypt.hash(pin, 10), failed_attempts: 0, locked_until: null, must_change: false, updated_at: new Date().toISOString(),
  });
  if (r.error) throw new Error(r.error.message);
  return pin;
}

export async function addPerson(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a, sb } = await ctx();
  const full_name = str(fd, "full_name");
  const phone = normalizePhone(str(fd, "phone"));
  if (!full_name) return bad(a.errName);
  if (!phone) return bad(a.errPhone);
  const admin = adminClient();
  const taken = await admin.from("profiles").select("id").eq("phone", phone).maybeSingle();
  if (taken.data) return bad(a.errPhoneTaken);
  try {
    const id = await ensureAuthUser(admin, phoneToAuthEmail(phone), phone);
    const r = await sb.from("profiles").insert({
      id, full_name, phone, role: role(str(fd, "role")), crew_id: opt(fd, "crew_id"),
      preferred_language: lang(str(fd, "lang")), employee_number: opt(fd, "employee_number"), active: true,
    });
    if (r.error) {
      await admin.auth.admin.deleteUser(id).catch(() => {});
      return bad(r.error.code === "23505" ? a.errPhoneTaken : a.errGeneric + r.error.message);
    }
    const pin = await setPin(id);
    revalidatePath("/admin", "layout");
    return done(`${a.okAdded} ${full_name}`, { pin });
  } catch (e) {
    return bad(a.errGeneric + (e as Error).message);
  }
}

export async function updatePerson(_: ActionState, fd: FormData): Promise<ActionState> {
  const { me, a, sb } = await ctx();
  const id = str(fd, "id"), full_name = str(fd, "full_name");
  const phone = normalizePhone(str(fd, "phone"));
  const newRole = role(str(fd, "role"));
  if (!full_name) return bad(a.errName);
  if (!phone) return bad(a.errPhone);
  const cur = await sb.from("profiles").select("phone, role").eq("id", id).single();
  if (cur.error) return bad(a.errGeneric + cur.error.message);
  if (id === me.id && newRole !== cur.data.role) return bad(a.errSelfRole);
  const phoneChanged = cur.data.phone !== phone;
  if (phoneChanged) {
    const taken = await sb.from("profiles").select("id").eq("phone", phone).maybeSingle();
    if (taken.data) return bad(a.errPhoneTaken);
  }
  // Profile first (the unique phone index catches races), then the auth email; undo the phone if that fails.
  const r = await sb.from("profiles").update({
    full_name, phone, role: newRole, crew_id: opt(fd, "crew_id"),
    preferred_language: lang(str(fd, "lang")), employee_number: opt(fd, "employee_number"),
  }).eq("id", id);
  if (r.error) return bad(r.error.code === "23505" ? a.errPhoneTaken : a.errGeneric + r.error.message);
  if (phoneChanged) {
    // login looks the user up by phone, then signs in the auth user whose email is derived from it
    const u = await adminClient().auth.admin.updateUserById(id, { email: phoneToAuthEmail(phone), email_confirm: true, user_metadata: { phone } });
    if (u.error) {
      await sb.from("profiles").update({ phone: cur.data.phone }).eq("id", id);
      return bad(a.errGeneric + u.error.message);
    }
  }
  if (newRole === "employee") {
    // a worker can't stay listed as a crew's foreman
    const c = await sb.from("crews").update({ foreman_id: null }).eq("foreman_id", id);
    if (c.error) return bad(a.errGeneric + c.error.message);
  }
  revalidatePath("/admin", "layout");
  return done(a.saved);
}

export async function resetPin(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a } = await ctx();
  try {
    return done(a.saved, { pin: await setPin(str(fd, "id")) });
  } catch (e) {
    return bad(a.errGeneric + (e as Error).message);
  }
}

export async function setPersonActive(_: ActionState, fd: FormData): Promise<ActionState> {
  const { me, a, sb } = await ctx();
  const id = str(fd, "id"), active = str(fd, "active") === "true";
  if (id === me.id && !active) return bad(a.errSelf);
  const r = await sb.from("profiles").update({ active }).eq("id", id);
  if (r.error) return bad(a.errGeneric + r.error.message);
  // Also block the login itself (no new sessions, no token refresh). Records stay.
  const b = await adminClient().auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
  if (b.error) return bad(a.errGeneric + b.error.message);
  revalidatePath("/admin", "layout");
  return done(a.saved);
}

// ---------------------------------------------------------------- crews + jobsites
async function checkForeman(sb: Awaited<ReturnType<typeof userClient>>, id: string | null) {
  if (!id) return true;
  const r = await sb.from("profiles").select("role").eq("id", id).single();
  return !r.error && (r.data.role === "foreman" || r.data.role === "admin");
}

export async function saveCrew(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a, sb } = await ctx();
  const id = opt(fd, "id"), name = str(fd, "name"), foreman_id = opt(fd, "foreman_id");
  if (!name) return bad(a.errName);
  if (!(await checkForeman(sb, foreman_id))) return bad(a.errForemanRole);
  const row = { name, foreman_id, default_jobsite_id: opt(fd, "default_jobsite_id"), active: id ? str(fd, "active") === "on" : true };
  const r = id ? await sb.from("crews").update(row).eq("id", id) : await sb.from("crews").insert(row);
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(id ? a.saved : a.okAdded);
}

export async function saveJobsite(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a, sb } = await ctx();
  const id = opt(fd, "id"), name = str(fd, "name");
  if (!name) return bad(a.errName);
  const row = { name, address: opt(fd, "address"), active: id ? str(fd, "active") === "on" : true };
  const r = id ? await sb.from("jobsites").update(row).eq("id", id) : await sb.from("jobsites").insert(row);
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(id ? a.saved : a.okAdded);
}

// ---------------------------------------------------------------- calendar
export async function addHoliday(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a, sb } = await ctx();
  const date = str(fd, "date"), name_en = str(fd, "name_en"), name_es = str(fd, "name_es") || str(fd, "name_en");
  if (!isDate(date)) return bad(a.errDate);
  if (!name_en) return bad(a.errName);
  const r = await sb.from("holidays").upsert({ date, name_en, name_es });
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.okAdded);
}

export async function removeHoliday(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a, sb } = await ctx();
  const r = await sb.from("holidays").delete().eq("date", str(fd, "date"));
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.okRemoved);
}

export async function addCrewDay(_: ActionState, fd: FormData): Promise<ActionState> {
  const { me, a, sb } = await ctx();
  const date = str(fd, "date");
  if (!isDate(date)) return bad(a.errDate);
  const r = await sb.from("crew_days").upsert({ crew_id: str(fd, "crew_id"), date, worked: str(fd, "worked") === "true", note: opt(fd, "note"), created_by: me.id });
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.okAdded);
}

export async function removeCrewDay(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a, sb } = await ctx();
  const r = await sb.from("crew_days").delete().eq("crew_id", str(fd, "crew_id")).eq("date", str(fd, "date"));
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.okRemoved);
}

// ---------------------------------------------------------------- settings
export async function saveSettings(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a, sb } = await ctx();
  const amber = Number(str(fd, "overdue_amber_days")), red = Number(str(fd, "overdue_red_days"));
  const start = str(fd, "rotation_start_week");
  if (!Number.isInteger(red) || red < 1 || red > 10 || !Number.isInteger(amber) || amber < 1 || amber > red) return bad(a.errDays);
  if (!isMonday(start)) return bad(a.errMonday);
  const r = await sb.from("company_settings").update({
    overdue_amber_days: amber, overdue_red_days: red, rotation_start_week: start, drive_folder_id: opt(fd, "drive_folder_id"), updated_at: new Date().toISOString(),
  }).eq("id", 1);
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.saved);
}

// ---------------------------------------------------------------- hazards
export async function setHazardStatus(_: ActionState, fd: FormData): Promise<ActionState> {
  const { a, sb } = await ctx();
  const status = str(fd, "status");
  if (!["new", "seen", "closed"].includes(status)) return bad(a.errGeneric + "status");
  const r = await sb.from("hazard_reports").update({ status }).eq("id", str(fd, "id"));
  if (r.error) return bad(a.errGeneric + r.error.message);
  revalidatePath("/admin", "layout");
  return done(a.saved);
}
