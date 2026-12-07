import { addDays, type ISODate } from "./workdays";

/** Number of talks in the yearly rotation. */
export const ROTATION_SIZE = 52;

export const addWeeks = (week: ISODate, n: number): ISODate => addDays(week, 7 * n);

/**
 * Talk number the rotation proposes for a week. rotation_start_week = talk #1,
 * then #2 the next Monday… and back to #1 after #52. Weeks before the start wrap backwards.
 */
export function proposedTalkNumber(week: ISODate, rotationStart: ISODate, size = ROTATION_SIZE): number {
  const days = (Date.parse(`${week}T00:00:00Z`) - Date.parse(`${rotationStart}T00:00:00Z`)) / 86_400_000;
  const weeks = Math.floor(days / 7);
  return (((weeks % size) + size) % size) + 1;
}

/** "Dec 7 – 11, 2026" / "7 – 11 dic 2026" (Mon–Fri of the week). */
export function weekLabel(week: ISODate, lang: "en" | "es"): string {
  const mon = new Date(`${week}T12:00:00Z`);
  const fri = new Date(`${addDays(week, 4)}T12:00:00Z`);
  const loc = lang === "es" ? "es-MX" : "en-US";
  const o = { timeZone: "UTC" } as const;
  const sameMonth = mon.getUTCMonth() === fri.getUTCMonth();
  if (lang === "es") {
    const m = (d: Date) => d.toLocaleDateString(loc, { ...o, month: "short" }).replace(".", "");
    return sameMonth
      ? `${mon.getUTCDate()} – ${fri.getUTCDate()} ${m(fri)} ${fri.getUTCFullYear()}`
      : `${mon.getUTCDate()} ${m(mon)} – ${fri.getUTCDate()} ${m(fri)} ${fri.getUTCFullYear()}`;
  }
  const m = (d: Date) => d.toLocaleDateString(loc, { ...o, month: "short" });
  return sameMonth
    ? `${m(mon)} ${mon.getUTCDate()} – ${fri.getUTCDate()}, ${fri.getUTCFullYear()}`
    : `${m(mon)} ${mon.getUTCDate()} – ${m(fri)} ${fri.getUTCDate()}, ${fri.getUTCFullYear()}`;
}
