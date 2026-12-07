import "server-only";
import fs from "node:fs";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { BRAND } from "@/lib/brand";
import { loadSignatureImages, loadWeek } from "./data";
import { weekCsv } from "./csv";
import { weekPdf } from "./pdf";
import { readServiceAccount, uploadToDrive } from "./drive";

let logoCache: Uint8Array | null = null;
export function logoBytes(): Uint8Array {
  logoCache ??= fs.readFileSync(path.join(/* turbopackIgnore: true */ process.cwd(), BRAND.logoFile));
  return logoCache;
}

const slug = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "");
export const weekFileName = (week: string, ext: "csv" | "pdf") => `B12-toolbox-talks-week-${week}.${ext}`;
export const meetingFileName = (date: string, crew: string, talk: number) => `B12-toolbox-talk-${String(talk).padStart(2, "0")}-${slug(crew)}-${date}.pdf`;

/** CSV + PDF packet for a week. `sb` decides what is visible (admin user client, or service role for the scheduled job). */
export async function buildWeekFiles(sb: SupabaseClient, week: string, timezone: string, now = new Date()) {
  const rec = await loadWeek(sb, week, timezone);
  const paths = [...rec.meetings.flatMap((m) => m.signatures.map((s) => s.signature_path)), ...rec.individual.map((s) => s.signature_path)];
  const images = await loadSignatureImages(sb, paths);
  const csv = new TextEncoder().encode(weekCsv(rec));
  const pdf = await weekPdf(rec, images, logoBytes(), now);
  return {
    csv, pdf,
    counts: { meetings: rec.meetings.length, crewSignatures: rec.meetings.reduce((n, m) => n + m.signatures.length, 0), individual: rec.individual.length, missingImages: paths.length - images.size },
  };
}

type Log = { kind: "weekly_csv" | "weekly_pdf" | "drive_upload" | "meeting_pdf"; params: object; file_path?: string | null; status?: string; error?: string | null; created_by?: string | null };
export async function logExport(service: SupabaseClient, rows: Log[]) {
  if (rows.length) await service.from("export_log").insert(rows.map((r) => ({ status: "ok", ...r })));
}

/**
 * Store the week's CSV + PDF in the private `reports` bucket and, if set up, copy them to Google Drive.
 * Never throws for Drive problems: they are logged and returned so the files are still saved.
 */
export async function exportWeek(opts: { data: SupabaseClient; service: SupabaseClient; week: string; timezone: string; by: string | null; drive: boolean; now?: Date }) {
  const { data, service, week, timezone, by } = opts;
  const files = await buildWeekFiles(data, week, timezone, opts.now);
  const stored: string[] = [];
  const logs: Log[] = [];
  for (const [ext, bytes, mime] of [["csv", files.csv, "text/csv"], ["pdf", files.pdf, "application/pdf"]] as const) {
    const p = `weekly/${week}/${weekFileName(week, ext)}`;
    const up = await service.storage.from("reports").upload(p, bytes, { contentType: mime, upsert: true });
    logs.push({ kind: ext === "csv" ? "weekly_csv" : "weekly_pdf", params: { week, ...files.counts }, file_path: p, status: up.error ? "error" : "ok", error: up.error?.message ?? null, created_by: by });
    if (!up.error) stored.push(p);
  }
  let drive: { status: "skipped" | "ok" | "error"; message?: string; links?: string[] } = { status: "skipped", message: "not set up" };
  if (opts.drive) {
    const sa = readServiceAccount();
    const { data: s } = await service.from("company_settings").select("drive_folder_id").eq("id", 1).single();
    if (!sa || !s?.drive_folder_id) {
      drive = { status: "skipped", message: !sa ? "GOOGLE_SERVICE_ACCOUNT_JSON not set" : "Drive folder ID not set in Settings" };
    } else {
      try {
        const links: string[] = [];
        for (const [ext, bytes, mime] of [["csv", files.csv, "text/csv"], ["pdf", files.pdf, "application/pdf"]] as const) {
          const r = await uploadToDrive({ name: weekFileName(week, ext), mime, bytes, folderId: s.drive_folder_id }, sa);
          links.push(r.webViewLink ?? r.id);
        }
        drive = { status: "ok", links };
      } catch (e) {
        drive = { status: "error", message: (e as Error).message };
      }
      logs.push({ kind: "drive_upload", params: { week, ...drive }, status: drive.status, error: drive.status === "error" ? drive.message : null, created_by: by });
    }
  }
  await logExport(service, logs);
  return { counts: files.counts, stored, drive };
}
