import Link from "next/link";
import { adminDict } from "@/lib/admin/guard";
import { userClient } from "@/lib/supabase/server";
import { addWeeks, weekLabel } from "@/lib/rotation";
import { addDays, localDate, weekStart } from "@/lib/workdays";
import { readServiceAccount } from "@/lib/reports/drive";
import { DriveButton } from "@/components/admin/DriveButton";

export default async function ReportsPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { a, lang } = await adminDict();
  const sb = await userClient();
  const { data: s } = await sb.from("company_settings").select("timezone, drive_folder_id").eq("id", 1).single();
  const tz = s?.timezone ?? "America/Los_Angeles";
  const thisWeek = weekStart(localDate(new Date(), tz));
  const w = (await searchParams).w;
  const week = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? weekStart(w) : thisWeek;
  const loc = lang === "es" ? "es-MX" : "en-US";
  const [{ data: meetings }, { data: indiv }, { data: logs }] = await Promise.all([
    sb.from("meetings")
      .select("id, started_at, crew:crews(name), tv:talk_versions(talk:talks!talk_versions_talk_id_fkey(number)), sigs:signatures(count)")
      .gte("started_at", `${addDays(week, -1)}T00:00:00Z`).lt("started_at", `${addDays(week, 8)}T00:00:00Z`).order("started_at"),
    sb.from("signatures").select("signed_at").eq("mode", "individual")
      .gte("signed_at", `${addDays(week, -1)}T00:00:00Z`).lt("signed_at", `${addDays(week, 8)}T00:00:00Z`),
    sb.from("export_log").select("id, kind, status, error, params, created_at").order("created_at", { ascending: false }).limit(8),
  ]);
  type M = { id: string; started_at: string; crew: { name: string } | null; tv: { talk: { number: number } | null } | null; sigs: { count: number }[] };
  const list = ((meetings ?? []) as unknown as M[]).filter((m) => { const d = localDate(m.started_at, tz); return d >= week && d <= addDays(week, 6); });
  const individual = (indiv ?? []).filter((x) => { const d = localDate(x.signed_at, tz); return d >= week && d <= addDays(week, 6); }).length;
  const driveReady = !!readServiceAccount() && !!s?.drive_folder_id;
  const btn = "flex min-h-12 items-center rounded-lg border-2 border-ink px-4 font-bold";

  return (
    <main className="flex flex-col gap-5" data-testid="reports-page">
      <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[auto_1fr_auto]">
        <h1 className="col-span-2 text-center text-xl font-black sm:order-2 sm:col-span-1">{a.reports} · {weekLabel(week, lang)}</h1>
        <Link href={`/admin/reports?w=${addWeeks(week, -1)}`} className="justify-self-start rounded-lg border-2 border-ink px-3 py-2 font-bold sm:order-1" data-testid="prev-week">{a.prevWeek}</Link>
        <Link href={`/admin/reports?w=${addWeeks(week, 1)}`} className="justify-self-end rounded-lg border-2 border-ink px-3 py-2 font-bold sm:order-3">{a.nextWeekBtn}</Link>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border-4 border-ink p-4">
        <div className="flex flex-wrap gap-2">
          <a href={`/api/reports/week?w=${week}&format=csv`} className={`${btn} bg-safety`} data-testid="weekly-csv">⬇ {a.weeklyCsv}</a>
          <a href={`/api/reports/week?w=${week}&format=pdf`} target="_blank" className={`${btn} bg-safety`} data-testid="weekly-pdf">📄 {a.weeklyPdf}</a>
        </div>
        <DriveButton week={week} labels={{ send: a.sendDrive, ok: a.driveOk, skipped: a.driveSkipped, error: a.driveError }} />
        {!driveReady && <p className="text-sm">{a.driveNotSet}</p>}
        <p className="text-sm text-neutral-700">{a.autoWeekly}</p>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-black">{a.meetingsThisWeek}</h2>
        <p className="text-sm">{individual} {a.individualThisWeek}</p>
        {list.length === 0 ? <p>{a.noMeetings}</p> : (
          <ul className="flex flex-col divide-y-2 divide-neutral-200 rounded-xl border-2 border-ink" data-testid="meeting-list">
            {list.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                <span>
                  <b>{new Date(m.started_at).toLocaleString(loc, { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</b>
                  {" · "}{m.crew?.name}{m.tv?.talk ? ` · ${a.talk} #${m.tv.talk.number}` : ""} · {m.sigs?.[0]?.count ?? 0} {a.signers}
                </span>
                <a href={`/api/reports/meeting/${m.id}`} target="_blank" className="rounded-lg border-2 border-ink px-3 py-1 font-bold" data-testid="meeting-pdf">📄 {a.pdf}</a>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-black">{a.recentExports}</h2>
        <ul className="flex flex-col gap-1 text-sm" data-testid="export-log">
          {(logs ?? []).map((l) => (
            <li key={l.id}>
              {new Date(l.created_at).toLocaleString(loc, { timeZone: tz, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })} · {l.kind}
              {(l.params as { week?: string })?.week ? ` · ${(l.params as { week: string }).week}` : ""} · <span className={l.status === "ok" ? "text-ok" : l.status === "skipped" ? "" : "font-bold text-bad"}>{l.status}</span>
              {l.error ? ` · ${l.error}` : ""}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
