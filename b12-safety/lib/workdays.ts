/**
 * Working-day math for T8 CCR 1509(e) ("toolbox meetings at least every 10 working days").
 * Working day = Mon–Fri, not in the company holiday list, evaluated in the company timezone.
 * Dates are plain "YYYY-MM-DD" strings to avoid UTC-midnight bugs.
 */

export type ISODate = string; // "2027-01-05"
export type ComplianceStatus = "green" | "amber" | "red";

/** Calendar date (YYYY-MM-DD) of an instant in a given IANA timezone. */
export function localDate(instant: Date | string, timeZone = "America/Los_Angeles"): ISODate {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  // en-CA formats as YYYY-MM-DD
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

function parse(d: ISODate): Date {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new Error(`Bad date: ${d}`);
  return new Date(`${d}T00:00:00Z`);
}
function fmt(d: Date): ISODate {
  return d.toISOString().slice(0, 10);
}
export function addDays(d: ISODate, n: number): ISODate {
  const x = parse(d);
  x.setUTCDate(x.getUTCDate() + n);
  return fmt(x);
}

/**
 * Per-crew exceptions to the company calendar (REVIEW item in PLAN: "working days" may mean
 * days the crew actually worked). worked = e.g. a Saturday the crew worked; off = e.g. a rain-out.
 */
export interface CrewDays {
  worked?: Iterable<ISODate>;
  off?: Iterable<ISODate>;
}
type DaySets = { worked: ReadonlySet<ISODate>; off: ReadonlySet<ISODate> };
const toSets = (c?: CrewDays): DaySets => ({ worked: new Set(c?.worked ?? []), off: new Set(c?.off ?? []) });

export function isWorkingDay(d: ISODate, holidays: ReadonlySet<ISODate>, crew?: DaySets): boolean {
  if (crew?.off.has(d)) return false;
  if (crew?.worked.has(d)) return true;
  const dow = parse(d).getUTCDay(); // 0 Sun .. 6 Sat
  return dow >= 1 && dow <= 5 && !holidays.has(d);
}

/** Working days d with from < d <= to. Returns 0 if to <= from. */
export function workingDaysBetween(from: ISODate, to: ISODate, holidays: Iterable<ISODate> = [], crewDays?: CrewDays): number {
  const h = new Set(holidays);
  const c = toSets(crewDays);
  if (parse(to) <= parse(from)) return 0;
  let n = 0;
  for (let d = addDays(from, 1); parse(d) <= parse(to); d = addDays(d, 1)) if (isWorkingDay(d, h, c)) n++;
  return n;
}

/** The date the next meeting is due: the `redDays`-th working day after `from`. */
export function dueDate(from: ISODate, redDays: number, holidays: Iterable<ISODate> = [], crewDays?: CrewDays): ISODate {
  const h = new Set(holidays);
  const c = toSets(crewDays);
  let d = from;
  for (let n = 0; n < redDays; ) {
    d = addDays(d, 1);
    if (isWorkingDay(d, h, c)) n++;
  }
  return d;
}

export interface CrewCompliance {
  workingDaysSince: number | null; // null = never had a meeting
  status: ComplianceStatus;
}

/** Days since the crew's last foreman-led meeting + colour. Red when > redDays (default 10). */
export function crewCompliance(
  lastMeetingAt: Date | string | null,
  now: Date | string,
  holidays: Iterable<ISODate>,
  opts: { timeZone?: string; amberDays?: number; redDays?: number; crewDays?: CrewDays } = {},
): CrewCompliance {
  const { timeZone = "America/Los_Angeles", amberDays = 8, redDays = 10, crewDays } = opts;
  if (!lastMeetingAt) return { workingDaysSince: null, status: "red" };
  const n = workingDaysBetween(localDate(lastMeetingAt, timeZone), localDate(now, timeZone), holidays, crewDays);
  return { workingDaysSince: n, status: n > redDays ? "red" : n >= amberDays ? "amber" : "green" };
}

/** Monday (YYYY-MM-DD) of the week containing d. */
export function weekStart(d: ISODate): ISODate {
  const dow = parse(d).getUTCDay();
  return addDays(d, dow === 0 ? -6 : 1 - dow);
}
