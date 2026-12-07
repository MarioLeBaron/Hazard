import Link from "next/link";
import { adminDict, fmtPhone, requireAdmin } from "@/lib/admin/guard";
import { userClient } from "@/lib/supabase/server";
import type { AdminDict } from "@/lib/i18n/admin";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { addPerson, resetPin, setPersonActive, updatePerson } from "../actions";

type Person = { id: string; full_name: string; phone: string; role: "employee" | "foreman" | "admin"; crew_id: string | null; preferred_language: "en" | "es"; employee_number: string | null; active: boolean };
type Crew = { id: string; name: string };

const input = "min-h-12 rounded-lg border-2 border-ink bg-white px-3";

function PersonFields({ a, crews, p }: { a: AdminDict; crews: Crew[]; p?: Person }) {
  return (
    <>
      <label className="flex min-w-48 flex-1 flex-col gap-1 text-sm font-bold">{a.fullName}
        <input name="full_name" required defaultValue={p?.full_name} className={input} /></label>
      <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm font-bold">{a.phone}
        <input name="phone" type="tel" inputMode="tel" required defaultValue={p ? fmtPhone(p.phone) : ""} placeholder="(559) 555-0123" className={input} /></label>
      <label className="flex flex-col gap-1 text-sm font-bold">{a.role}
        <select name="role" defaultValue={p?.role ?? "employee"} className={input}>
          <option value="employee">{a.roleEmployee}</option>
          <option value="foreman">{a.roleForeman}</option>
          <option value="admin">{a.roleAdmin}</option>
        </select></label>
      <label className="flex flex-col gap-1 text-sm font-bold">{a.crew}
        <select name="crew_id" defaultValue={p?.crew_id ?? ""} className={input}>
          <option value="">{a.noCrew}</option>
          {crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select></label>
      <label className="flex flex-col gap-1 text-sm font-bold">{a.language}
        <select name="lang" defaultValue={p?.preferred_language ?? "es"} className={input}>
          <option value="es">{a.spanish}</option>
          <option value="en">{a.english}</option>
        </select></label>
      <label className="flex w-40 flex-col gap-1 text-sm font-bold">{a.empNo}
        <input name="employee_number" defaultValue={p?.employee_number ?? ""} className={input} /></label>
    </>
  );
}

export default async function PeoplePage({ searchParams }: { searchParams: Promise<{ all?: string }> }) {
  const me = await requireAdmin();
  const { a } = await adminDict();
  const sb = await userClient();
  const showAll = (await searchParams).all === "1";
  const [{ data: people }, { data: crews }] = await Promise.all([
    sb.from("profiles").select("id, full_name, phone, role, crew_id, preferred_language, employee_number, active").order("active", { ascending: false }).order("full_name"),
    sb.from("crews").select("id, name").eq("active", true).order("name"),
  ]);
  const list = ((people ?? []) as Person[]).filter((p) => showAll || p.active);
  const crewName = new Map(((crews ?? []) as Crew[]).map((c) => [c.id, c.name]));
  const roleLabel = { employee: a.roleEmployee, foreman: a.roleForeman, admin: a.roleAdmin };

  return (
    <main className="flex flex-col gap-4">
      <details className="rounded-xl border-4 border-ink p-4" open={list.length === 0}>
        <summary className="cursor-pointer text-lg font-black" data-testid="add-person">{a.addPerson}</summary>
        <ActionForm action={addPerson} className="mt-3 flex flex-wrap items-end gap-3" resetOnOk pinLabel={a.newPin} testId="add-person-form">
          <PersonFields a={a} crews={(crews ?? []) as Crew[]} />
          <Submit className="bg-safety" testId="add-person-submit">{a.add}</Submit>
        </ActionForm>
      </details>

      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black">{list.length} {a.people}</h1>
        <Link href={showAll ? "/admin/people" : "/admin/people?all=1"} className="text-sm font-bold underline">{showAll ? a.navPeople : a.showInactive}</Link>
      </div>

      <ul className="flex flex-col divide-y-2 divide-neutral-200 rounded-xl border-2 border-ink" data-testid="people-list">
        {list.map((p) => (
          <li key={p.id} className={`flex flex-col gap-2 p-3 ${p.active ? "" : "bg-neutral-100 text-neutral-500"}`} data-testid={`person-${p.phone}`}>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-bold">{p.full_name}{!p.active && ` · ${a.inactive}`}</span>
              <span className="text-sm">
                {roleLabel[p.role]} · {p.crew_id ? crewName.get(p.crew_id) ?? "?" : a.noCrew} · {p.preferred_language.toUpperCase()} · <a href={`tel:${p.phone}`} className="underline">{fmtPhone(p.phone)}</a>
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              <ActionForm action={resetPin} confirm={a.confirmReset} pinLabel={a.newPin} className="flex flex-wrap gap-2">
                <input type="hidden" name="id" value={p.id} />
                <Submit className="bg-white text-sm" testId="reset-pin">{a.resetPin}</Submit>
              </ActionForm>
              {p.id !== me.id && (
                <ActionForm action={setPersonActive} confirm={p.active ? a.confirmDeactivate : undefined}>
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="active" value={String(!p.active)} />
                  <Submit className="bg-white text-sm" testId={p.active ? "deactivate" : "reactivate"}>{p.active ? a.deactivate : a.reactivate}</Submit>
                </ActionForm>
              )}
            </div>
            <details>
              <summary className="cursor-pointer text-sm font-bold underline">{a.edit}</summary>
              <ActionForm action={updatePerson} className="mt-2 flex flex-wrap items-end gap-3" testId="edit-person-form">
                <input type="hidden" name="id" value={p.id} />
                <PersonFields a={a} crews={(crews ?? []) as Crew[]} p={p} />
                <Submit className="bg-safety">{a.save}</Submit>
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
    </main>
  );
}
