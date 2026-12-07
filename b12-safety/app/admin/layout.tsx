import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { AdminNav } from "@/components/admin/AdminNav";
import { getDict } from "@/lib/i18n/server";
import { adminDict, requireAdmin } from "@/lib/admin/guard";
import { userClient } from "@/lib/supabase/server";
import { localDate, weekStart } from "@/lib/workdays";

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const me = await requireAdmin();
  const { t, lang } = await getDict();
  const { a } = await adminDict();
  const sb = await userClient();
  const { data: s } = await sb.from("company_settings").select("timezone").eq("id", 1).single();
  const week = weekStart(localDate(new Date(), s?.timezone ?? "America/Los_Angeles"));
  const [{ data: rel }, { count: newHazards }] = await Promise.all([
    sb.from("weekly_releases").select("id").eq("week_start", week).maybeSingle(),
    sb.from("hazard_reports").select("id", { count: "exact", head: true }).eq("status", "new"),
  ]);
  return (
    <div className="min-h-dvh bg-white">
      <Header t={t} lang={lang} />
      <AdminNav logoutLabel={a.logout} items={[
        { href: "/admin", label: a.navDashboard },
        { href: "/admin/week", label: a.navWeek, badge: !rel },
        { href: "/admin/reports", label: a.navReports },
        { href: "/admin/hazards", label: a.navHazards, badge: (newHazards ?? 0) > 0 },
        { href: "/admin/people", label: a.navPeople },
        { href: "/admin/crews", label: a.navCrews },
        { href: "/admin/calendar", label: a.navCalendar },
        { href: "/admin/settings", label: a.navSettings },
        { href: "/crew", label: a.navCrewMode },
      ]} />
      <div className="mx-auto max-w-5xl p-4" data-admin={me.id}>{children}</div>
    </div>
  );
}
