import { adminDict } from "@/lib/admin/guard";
import { loadSettings } from "@/lib/admin/load";
import { userClient } from "@/lib/supabase/server";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { saveSettings } from "../actions";

const input = "min-h-12 w-40 rounded-lg border-2 border-ink bg-white px-3";

export default async function SettingsPage() {
  const { a } = await adminDict();
  const s = await loadSettings(await userClient());
  return (
    <main className="flex flex-col gap-4">
      <h1 className="text-xl font-black">{a.settings}</h1>
      <ActionForm action={saveSettings} className="flex flex-col gap-4 rounded-xl border-4 border-ink p-4" testId="settings-form">
        <label className="flex flex-col gap-1 font-bold">{a.amberDays}
          <input type="number" name="overdue_amber_days" min={1} max={10} defaultValue={s.overdue_amber_days} className={input} /></label>
        <label className="flex flex-col gap-1 font-bold">{a.redDays}
          <input type="number" name="overdue_red_days" min={1} max={10} defaultValue={s.overdue_red_days} className={input} /></label>
        <label className="flex flex-col gap-1 font-bold">{a.rotationStart}
          <input type="date" name="rotation_start_week" defaultValue={s.rotation_start_week} className={input} /></label>
        <label className="flex flex-col gap-1 font-bold">{a.driveFolder}
          <input name="drive_folder_id" defaultValue={s.drive_folder_id ?? ""} className="min-h-12 w-full rounded-lg border-2 border-ink bg-white px-3 font-mono text-sm" /></label>
        <p className="text-sm">{a.timezone}: <b>{s.timezone}</b></p>
        <Submit className="self-start bg-safety">{a.save}</Submit>
      </ActionForm>
    </main>
  );
}
