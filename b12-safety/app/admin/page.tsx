import Link from "next/link";
import { adminDict, fmtPhone } from "@/lib/admin/guard";
import { loadDashboard } from "@/lib/admin/load";
import { userClient } from "@/lib/supabase/server";
import { fill } from "@/lib/i18n/admin";
import type { ComplianceStatus } from "@/lib/workdays";

const COLOR: Record<ComplianceStatus, string> = {
  red: "border-bad bg-red-50",
  amber: "border-warn bg-amber-50",
  green: "border-ok bg-green-50",
};
const PILL: Record<ComplianceStatus, string> = { red: "bg-bad text-white", amber: "bg-warn text-white", green: "bg-ok text-white" };

export default async function Dashboard() {
  const { a, lang } = await adminDict();
  const sb = await userClient();
  const { settings, dash } = await loadDashboard(sb);
  const loc = lang === "es" ? "es-MX" : "en-US";
  const tz = settings.timezone;
  const day = (iso: string) => new Date(iso).toLocaleDateString(loc, { timeZone: tz, weekday: "short", month: "short", day: "numeric" });
  const plainDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(loc, { timeZone: "UTC", weekday: "short", month: "short", day: "numeric" });
  const { data: rel } = await sb.from("weekly_releases").select("id").eq("week_start", dash.week).maybeSingle();
  const statusLabel = { red: a.red, amber: a.amber, green: a.green };

  return (
    <main className="flex flex-col gap-6">
      {!rel && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-4 border-ink bg-safety p-4" data-testid="not-sent-banner">
          <p className="text-lg font-black">{a.thisWeekNotSent}</p>
          <Link href="/admin/week" className="rounded-lg border-2 border-ink bg-white px-4 py-2 font-bold">{a.sendNow} →</Link>
        </div>
      )}

      <section className="flex flex-col gap-3">
        <h1 className="text-xl font-black">{a.compliance}</h1>
        <p className="flex flex-wrap gap-2 text-base font-bold" data-testid="status-counts">
          <span className={`rounded-full px-3 py-1 ${PILL.red}`}>{dash.counts.red} {a.red}</span>
          <span className={`rounded-full px-3 py-1 ${PILL.amber}`}>{dash.counts.amber} {a.amber}</span>
          <span className={`rounded-full px-3 py-1 ${PILL.green}`}>{dash.counts.green} {a.green}</span>
        </p>
        {dash.crews.length === 0 && <p>{a.noCrews}</p>}
        <div className="grid gap-3 sm:grid-cols-2">
          {dash.crews.map((c) => (
            <article key={c.id} className={`flex flex-col gap-2 rounded-xl border-4 p-4 ${COLOR[c.status]}`} data-testid={`crew-card-${c.id}`} data-status={c.status}>
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-lg font-black leading-tight">{c.name}</h2>
                <span className={`shrink-0 rounded-full px-3 py-0.5 text-sm font-bold ${PILL[c.status]}`}>{statusLabel[c.status]}</span>
              </div>
              <p className="flex items-baseline gap-2">
                <span className="text-4xl font-black" data-testid="days-since">{c.workingDaysSince ?? "—"}</span>
                <span className="text-sm">{c.workingDaysSince === null ? a.neverMet : a.daysSince}</span>
              </p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 text-sm">
                {c.lastMeetingAt && (<><dt className="font-bold">{a.lastMeeting}</dt><dd>{day(c.lastMeetingAt)}{c.lastTalkNumber ? ` · ${a.talk} #${c.lastTalkNumber}` : ""}</dd></>)}
                {c.dueBy && (<><dt className="font-bold">{a.dueBy}</dt><dd>{plainDay(c.dueBy)}</dd></>)}
                <dt className="font-bold">{a.foreman}</dt><dd>{c.foreman ?? a.noForeman}</dd>
                {c.jobsite && (<><dt className="font-bold">{a.jobsite}</dt><dd>{c.jobsite}</dd></>)}
                <dt className="font-bold">{a.signedWeek}</dt><dd data-testid="signed-week">{c.signedThisWeek} / {c.members} {a.members}</dd>
              </dl>
              {c.status === "red" && <p className="font-black text-bad">{a.overdueNow}</p>}
            </article>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-black">{fill(a.last30, dash.stats.days)}</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="stats">
          {[
            [a.statMeetings, dash.stats.meetings],
            [a.statCrewSigs, dash.stats.crewSignatures],
            [a.statIndividual, dash.stats.individualSignatures],
            [a.statFirstTry, dash.stats.firstTryPassPct === null ? "—" : `${dash.stats.firstTryPassPct}%`],
            [a.statGuests, dash.stats.guests],
            [a.statHazards, dash.stats.openHazards],
          ].map(([label, v]) => (
            <div key={String(label)} className="rounded-xl border-2 border-ink p-3">
              <p className="text-3xl font-black">{v}</p>
              <p className="text-sm">{label}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-xl font-black">{fill(a.overduePeople, settings.overdue_red_days)}</h2>
        {dash.overdue.length === 0 ? (
          <p className="font-bold text-ok">{a.nobodyOverdue}</p>
        ) : (
          <ul className="flex flex-col divide-y-2 divide-neutral-200 rounded-xl border-2 border-ink" data-testid="overdue-list">
            {dash.overdue.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span>
                  <span className="font-bold">{p.name}</span>
                  <span className="text-sm text-neutral-700"> · {p.crew ?? a.noCrew}</span>
                </span>
                <span className="text-sm">
                  {a.lastSigned}: <b>{p.lastSignedAt ? `${day(p.lastSignedAt)} (${p.workingDaysSince} ${a.days})` : a.never}</b>
                  {" · "}<a className="underline" href={`tel:${p.phone}`}>{fmtPhone(p.phone)}</a>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
