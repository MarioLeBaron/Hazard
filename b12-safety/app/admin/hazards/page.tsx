import Link from "next/link";
import { adminDict } from "@/lib/admin/guard";
import { userClient } from "@/lib/supabase/server";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { setHazardStatus } from "../actions";

type H = { id: string; note: string; photo_path: string | null; gps_lat: number | null; gps_lng: number | null; status: "new" | "seen" | "closed"; created_at: string;
  reporter: { full_name: string; phone: string } | null; jobsite: { name: string } | null };

export default async function HazardsPage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const { a, lang } = await adminDict();
  const sb = await userClient();
  const all = (await searchParams).all === "1";
  let q = sb.from("hazard_reports").select("id, note, photo_path, gps_lat, gps_lng, status, created_at, reporter:profiles(full_name, phone), jobsite:jobsites(name)")
    .order("created_at", { ascending: false }).limit(100);
  if (!all) q = q.neq("status", "closed");
  const { data } = await q;
  const list = (data ?? []) as unknown as H[];
  const paths = list.map((h) => h.photo_path).filter((p): p is string => !!p);
  const urls = new Map<string, string>();
  if (paths.length) {
    const { data: signed } = await sb.storage.from("hazard-photos").createSignedUrls(paths, 3600);
    for (const s of signed ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  const { data: st } = await sb.from("company_settings").select("timezone").eq("id", 1).single();
  const label = { new: a.statusNew, seen: a.statusSeen, closed: a.statusClosed };
  const pill = { new: "bg-bad text-white", seen: "bg-warn text-white", closed: "bg-neutral-300" };

  return (
    <main className="flex flex-col gap-4" data-testid="hazards-page">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black">{a.hazards}</h1>
        <Link href={all ? "/admin/hazards" : "/admin/hazards?all=1"} className="text-sm font-bold underline">{all ? a.hazards : a.showClosed}</Link>
      </div>
      {list.length === 0 && <p>{a.noHazards}</p>}
      <ul className="flex flex-col gap-3">
        {list.map((h) => (
          <li key={h.id} className="flex flex-col gap-2 rounded-xl border-2 border-ink p-3" data-testid={`hazard-${h.id}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm">
                <b>{new Date(h.created_at).toLocaleString(lang === "es" ? "es-MX" : "en-US", { timeZone: st?.timezone ?? "America/Los_Angeles", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</b>
                {" · "}{a.reportedBy}: {h.reporter?.full_name ?? "?"}{h.jobsite ? ` · ${h.jobsite.name}` : ""}
              </span>
              <span className={`rounded-full px-3 py-0.5 text-sm font-bold ${pill[h.status]}`} data-testid="hazard-status">{label[h.status]}</span>
            </div>
            <p className="whitespace-pre-wrap text-lg">{h.note}</p>
            {h.photo_path && urls.get(h.photo_path) && (
              // eslint-disable-next-line @next/next/no-img-element
              <a href={urls.get(h.photo_path)} target="_blank"><img src={urls.get(h.photo_path)} alt={a.photo} className="max-h-64 rounded-lg border-2 border-ink" /></a>
            )}
            <div className="flex flex-wrap gap-2">
              {h.gps_lat !== null && h.gps_lng !== null && (
                <a href={`https://maps.google.com/?q=${h.gps_lat},${h.gps_lng}`} target="_blank" rel="noopener noreferrer" className="flex min-h-12 items-center rounded-lg border-2 border-ink px-4 text-sm font-bold">📍 {a.openMap}</a>
              )}
              {h.status === "new" && (
                <ActionForm action={setHazardStatus}><input type="hidden" name="id" value={h.id} /><input type="hidden" name="status" value="seen" />
                  <Submit className="bg-white text-sm" testId="hazard-seen">{a.markSeen}</Submit></ActionForm>
              )}
              {h.status !== "closed" ? (
                <ActionForm action={setHazardStatus}><input type="hidden" name="id" value={h.id} /><input type="hidden" name="status" value="closed" />
                  <Submit className="bg-white text-sm" testId="hazard-close">{a.markClosed}</Submit></ActionForm>
              ) : (
                <ActionForm action={setHazardStatus}><input type="hidden" name="id" value={h.id} /><input type="hidden" name="status" value="new" />
                  <Submit className="bg-white text-sm">{a.reopen}</Submit></ActionForm>
              )}
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
