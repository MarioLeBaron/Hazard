import { adminDict } from "@/lib/admin/guard";
import { userClient } from "@/lib/supabase/server";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { saveCrew, saveJobsite } from "../actions";

type Crew = { id: string; name: string; foreman_id: string | null; default_jobsite_id: string | null; active: boolean };
type Site = { id: string; name: string; address: string | null; active: boolean };
const input = "min-h-12 rounded-lg border-2 border-ink bg-white px-3";

export default async function CrewsPage() {
  const { a } = await adminDict();
  const sb = await userClient();
  const [{ data: crews }, { data: sites }, { data: leads }, { data: members }] = await Promise.all([
    sb.from("crews").select("id, name, foreman_id, default_jobsite_id, active").order("active", { ascending: false }).order("name"),
    sb.from("jobsites").select("id, name, address, active").order("active", { ascending: false }).order("name"),
    sb.from("profiles").select("id, full_name").in("role", ["foreman", "admin"]).eq("active", true).order("full_name"),
    sb.from("profiles").select("crew_id").eq("active", true).not("crew_id", "is", null),
  ]);
  const count = new Map<string, number>();
  for (const m of members ?? []) count.set(m.crew_id as string, (count.get(m.crew_id as string) ?? 0) + 1);
  const activeSites = ((sites ?? []) as Site[]).filter((s) => s.active);

  const CrewFields = ({ c }: { c?: Crew }) => (
    <>
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-bold">{a.crewName}
        <input name="name" required defaultValue={c?.name} className={input} /></label>
      <label className="flex flex-col gap-1 text-sm font-bold">{a.foreman}
        <select name="foreman_id" defaultValue={c?.foreman_id ?? ""} className={input}>
          <option value="">{a.noForeman}</option>
          {(leads ?? []).map((p) => <option key={p.id} value={p.id}>{p.full_name}</option>)}
        </select></label>
      <label className="flex flex-col gap-1 text-sm font-bold">{a.defaultJobsite}
        <select name="default_jobsite_id" defaultValue={c?.default_jobsite_id ?? ""} className={input}>
          <option value="">{a.none}</option>
          {activeSites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
    </>
  );

  return (
    <main className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h1 className="text-xl font-black">{a.crews}</h1>
        <details className="rounded-xl border-4 border-ink p-4">
          <summary className="cursor-pointer text-lg font-black" data-testid="add-crew">{a.addCrew}</summary>
          <ActionForm action={saveCrew} className="mt-3 flex flex-wrap items-end gap-3" resetOnOk testId="add-crew-form">
            <CrewFields />
            <Submit className="bg-safety">{a.add}</Submit>
          </ActionForm>
        </details>
        <ul className="flex flex-col divide-y-2 divide-neutral-200 rounded-xl border-2 border-ink">
          {((crews ?? []) as Crew[]).map((c) => (
            <li key={c.id} className={`p-3 ${c.active ? "" : "bg-neutral-100 text-neutral-500"}`}>
              <details>
                <summary className="cursor-pointer">
                  <span className="font-bold">{c.name}</span>
                  <span className="text-sm"> · {(leads ?? []).find((p) => p.id === c.foreman_id)?.full_name ?? a.noForeman} · {count.get(c.id) ?? 0} {a.members}{!c.active && ` · ${a.inactive}`}</span>
                </summary>
                <ActionForm action={saveCrew} className="mt-2 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="id" value={c.id} />
                  <CrewFields c={c} />
                  <label className="flex min-h-12 items-center gap-2 font-bold"><input type="checkbox" name="active" defaultChecked={c.active} className="h-6 w-6" />{a.active}</label>
                  <Submit className="bg-safety">{a.save}</Submit>
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-black">{a.jobsites}</h2>
        <details className="rounded-xl border-4 border-ink p-4">
          <summary className="cursor-pointer text-lg font-black" data-testid="add-jobsite">{a.addJobsite}</summary>
          <ActionForm action={saveJobsite} className="mt-3 flex flex-wrap items-end gap-3" resetOnOk testId="add-jobsite-form">
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-bold">{a.siteName}<input name="name" required className={input} /></label>
            <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-bold">{a.address}<input name="address" className={input} /></label>
            <Submit className="bg-safety">{a.add}</Submit>
          </ActionForm>
        </details>
        <ul className="flex flex-col divide-y-2 divide-neutral-200 rounded-xl border-2 border-ink">
          {((sites ?? []) as Site[]).map((s) => (
            <li key={s.id} className={`p-3 ${s.active ? "" : "bg-neutral-100 text-neutral-500"}`}>
              <details>
                <summary className="cursor-pointer"><span className="font-bold">{s.name}</span><span className="text-sm"> · {s.address ?? ""}{!s.active && ` · ${a.inactive}`}</span></summary>
                <ActionForm action={saveJobsite} className="mt-2 flex flex-wrap items-end gap-3">
                  <input type="hidden" name="id" value={s.id} />
                  <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-bold">{a.siteName}<input name="name" required defaultValue={s.name} className={input} /></label>
                  <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-bold">{a.address}<input name="address" defaultValue={s.address ?? ""} className={input} /></label>
                  <label className="flex min-h-12 items-center gap-2 font-bold"><input type="checkbox" name="active" defaultChecked={s.active} className="h-6 w-6" />{a.active}</label>
                  <Submit className="bg-safety">{a.save}</Submit>
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
