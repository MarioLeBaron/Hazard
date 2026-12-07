import { adminDict } from "@/lib/admin/guard";
import { userClient } from "@/lib/supabase/server";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { addCrewDay, addHoliday, removeCrewDay, removeHoliday } from "../actions";

const input = "min-h-12 rounded-lg border-2 border-ink bg-white px-3";

export default async function CalendarPage() {
  const { a, lang } = await adminDict();
  const sb = await userClient();
  const since = new Date(Date.now() - 120 * 86_400_000).toISOString().slice(0, 10);
  const [{ data: holidays }, { data: days }, { data: crews }] = await Promise.all([
    sb.from("holidays").select("date, name_en, name_es").order("date"),
    sb.from("crew_days").select("crew_id, date, worked, note").gte("date", since).order("date", { ascending: false }),
    sb.from("crews").select("id, name").eq("active", true).order("name"),
  ]);
  const crewName = new Map((crews ?? []).map((c) => [c.id, c.name]));
  const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(lang === "es" ? "es-MX" : "en-US", { timeZone: "UTC", weekday: "short", year: "numeric", month: "short", day: "numeric" });

  return (
    <main className="flex flex-col gap-6">
      <section className="flex flex-col gap-3">
        <h1 className="text-xl font-black">{a.holidays}</h1>
        <ActionForm action={addHoliday} className="flex flex-wrap items-end gap-3 rounded-xl border-4 border-ink p-4" resetOnOk testId="add-holiday-form">
          <label className="flex flex-col gap-1 text-sm font-bold">{a.date}<input type="date" name="date" required className={input} /></label>
          <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm font-bold">{a.nameEn}<input name="name_en" required className={input} /></label>
          <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm font-bold">{a.nameEs}<input name="name_es" className={input} /></label>
          <Submit className="bg-safety">{a.addHoliday.replace("+ ", "")}</Submit>
        </ActionForm>
        <ul className="flex flex-col divide-y-2 divide-neutral-200 rounded-xl border-2 border-ink" data-testid="holiday-list">
          {(holidays ?? []).map((h) => (
            <li key={h.date} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <span><b>{fmt(h.date)}</b> · {lang === "es" ? h.name_es : h.name_en}</span>
              <ActionForm action={removeHoliday}>
                <input type="hidden" name="date" value={h.date} />
                <Submit className="bg-white text-sm">{a.remove}</Submit>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-xl font-black">{a.crewDays}</h2>
        <p className="text-sm">{a.crewDaysHelp}</p>
        <ActionForm action={addCrewDay} className="flex flex-wrap items-end gap-3 rounded-xl border-4 border-ink p-4" resetOnOk testId="add-crewday-form">
          <label className="flex flex-col gap-1 text-sm font-bold">{a.crew}
            <select name="crew_id" required className={input}>{(crews ?? []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label className="flex flex-col gap-1 text-sm font-bold">{a.date}<input type="date" name="date" required className={input} /></label>
          <label className="flex flex-col gap-1 text-sm font-bold">&nbsp;
            <select name="worked" className={input}><option value="false">{a.off}</option><option value="true">{a.worked}</option></select></label>
          <label className="flex min-w-40 flex-1 flex-col gap-1 text-sm font-bold">{a.note}<input name="note" className={input} /></label>
          <Submit className="bg-safety">{a.addException.replace("+ ", "")}</Submit>
        </ActionForm>
        <ul className="flex flex-col divide-y-2 divide-neutral-200 rounded-xl border-2 border-ink" data-testid="crewday-list">
          {(days ?? []).map((d) => (
            <li key={`${d.crew_id}-${d.date}`} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <span><b>{fmt(d.date)}</b> · {crewName.get(d.crew_id) ?? "?"} · {d.worked ? a.worked : a.off}{d.note ? ` · ${d.note}` : ""}</span>
              <ActionForm action={removeCrewDay}>
                <input type="hidden" name="crew_id" value={d.crew_id} />
                <input type="hidden" name="date" value={d.date} />
                <Submit className="bg-white text-sm">{a.remove}</Submit>
              </ActionForm>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
