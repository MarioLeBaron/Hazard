import { crewCompliance, dueDate, localDate, weekStart, workingDaysBetween, type ComplianceStatus, type ISODate } from "@/lib/workdays";

/** Raw rows the dashboard needs (loaded by loadDashboard; pure math in computeDashboard for tests). */
export type DashRaw = {
  settings: { timezone: string; overdue_amber_days: number; overdue_red_days: number };
  holidays: ISODate[];
  crews: { id: string; name: string; foreman_name: string | null; jobsite_name: string | null }[];
  crewDays: { crew_id: string; date: ISODate; worked: boolean }[];
  people: { id: string; full_name: string; role: string; crew_id: string | null; phone: string }[];
  /** Meetings (any age is fine, newest first preferred). */
  meetings: { id: string; crew_id: string; foreman_id: string; started_at: string; talk_number: number | null }[];
  /** Signatures from the last ~60 days. */
  signatures: { employee_id: string | null; signed_at: string; mode: "crew" | "individual"; quiz_attempts: number; meeting_id: string | null }[];
  openHazards: number;
};

export type CrewCard = {
  id: string;
  name: string;
  foreman: string | null;
  jobsite: string | null;
  members: number;
  signedThisWeek: number;
  lastMeetingAt: string | null;
  lastTalkNumber: number | null;
  workingDaysSince: number | null;
  status: ComplianceStatus;
  dueBy: ISODate | null;
  /** A meeting held on any day this week (Mon–today). */
  metThisWeek: boolean;
};

export type OverduePerson = { id: string; name: string; crew: string | null; lastSignedAt: string | null; workingDaysSince: number | null; phone: string };

export type Dashboard = {
  today: ISODate;
  week: ISODate;
  crews: CrewCard[];
  overdue: OverduePerson[];
  stats: {
    days: number;
    meetings: number;
    crewSignatures: number;
    individualSignatures: number;
    firstTryPassPct: number | null;
    guests: number;
    openHazards: number;
  };
  counts: { red: number; amber: number; green: number };
};

export const STATS_DAYS = 30;

export function computeDashboard(raw: DashRaw, now: Date): Dashboard {
  const tz = raw.settings.timezone;
  const today = localDate(now, tz);
  const week = weekStart(today);
  const amber = raw.settings.overdue_amber_days;
  const red = raw.settings.overdue_red_days;
  const crewName = new Map(raw.crews.map((c) => [c.id, c.name]));

  const crewDaysOf = (crewId: string) => ({
    worked: raw.crewDays.filter((d) => d.crew_id === crewId && d.worked).map((d) => d.date),
    off: raw.crewDays.filter((d) => d.crew_id === crewId && !d.worked).map((d) => d.date),
  });

  const lastMeeting = new Map<string, DashRaw["meetings"][number]>();
  for (const m of raw.meetings) {
    const cur = lastMeeting.get(m.crew_id);
    if (!cur || m.started_at > cur.started_at) lastMeeting.set(m.crew_id, m);
  }
  const signedThisWeek = new Set(
    raw.signatures.filter((s) => s.employee_id && localDate(s.signed_at, tz) >= week).map((s) => s.employee_id as string),
  );

  const order: Record<ComplianceStatus, number> = { red: 0, amber: 1, green: 2 };
  const crews: CrewCard[] = raw.crews
    .map((c) => {
      const m = lastMeeting.get(c.id) ?? null;
      const cd = crewDaysOf(c.id);
      const comp = crewCompliance(m?.started_at ?? null, now, raw.holidays, { timeZone: tz, amberDays: amber, redDays: red, crewDays: cd });
      const members = raw.people.filter((p) => p.crew_id === c.id);
      return {
        id: c.id,
        name: c.name,
        foreman: c.foreman_name,
        jobsite: c.jobsite_name,
        members: members.length,
        signedThisWeek: members.filter((p) => signedThisWeek.has(p.id)).length,
        lastMeetingAt: m?.started_at ?? null,
        lastTalkNumber: m?.talk_number ?? null,
        workingDaysSince: comp.workingDaysSince,
        status: comp.status,
        dueBy: m ? dueDate(localDate(m.started_at, tz), red, raw.holidays, cd) : null,
        metThisWeek: !!m && localDate(m.started_at, tz) >= week,
      };
    })
    .sort((a, b) => order[a.status] - order[b.status] || (b.workingDaysSince ?? 999) - (a.workingDaysSince ?? 999) || a.name.localeCompare(b.name));

  // People with no signature (crew or individual) in more than `red` working days.
  // Leading a meeting counts for the foreman (they run it, they don't sign the roster).
  const lastSig = new Map<string, string>();
  const seen = (id: string, at: string) => {
    const cur = lastSig.get(id);
    if (!cur || at > cur) lastSig.set(id, at);
  };
  for (const s of raw.signatures) if (s.employee_id) seen(s.employee_id, s.signed_at);
  for (const m of raw.meetings) seen(m.foreman_id, m.started_at);
  const overdue: OverduePerson[] = raw.people
    .filter((p) => p.role !== "admin")
    .map((p) => {
      const at = lastSig.get(p.id) ?? null;
      const n = at ? workingDaysBetween(localDate(at, tz), today, raw.holidays, p.crew_id ? crewDaysOf(p.crew_id) : undefined) : null;
      return { id: p.id, name: p.full_name, crew: p.crew_id ? crewName.get(p.crew_id) ?? null : null, lastSignedAt: at, workingDaysSince: n, phone: p.phone };
    })
    .filter((p) => p.workingDaysSince === null || p.workingDaysSince > red)
    .sort((a, b) => (b.workingDaysSince ?? 9999) - (a.workingDaysSince ?? 9999) || a.name.localeCompare(b.name));

  const since = now.getTime() - STATS_DAYS * 86_400_000;
  const recentSigs = raw.signatures.filter((s) => Date.parse(s.signed_at) >= since);
  const individual = recentSigs.filter((s) => s.mode === "individual");
  const firstTry = individual.filter((s) => s.quiz_attempts === 1).length;

  return {
    today,
    week,
    crews,
    overdue,
    stats: {
      days: STATS_DAYS,
      meetings: raw.meetings.filter((m) => Date.parse(m.started_at) >= since).length,
      crewSignatures: recentSigs.filter((s) => s.mode === "crew").length,
      individualSignatures: individual.length,
      firstTryPassPct: individual.length ? Math.round((100 * firstTry) / individual.length) : null,
      guests: recentSigs.filter((s) => s.employee_id === null).length,
      openHazards: raw.openHazards,
    },
    counts: {
      red: crews.filter((c) => c.status === "red").length,
      amber: crews.filter((c) => c.status === "amber").length,
      green: crews.filter((c) => c.status === "green").length,
    },
  };
}
