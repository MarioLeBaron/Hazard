import { localDate } from "@/lib/workdays";
import type { WeekRecords } from "./types";

/** RFC 4180 field; also neutralises spreadsheet formulas (=, +, -, @) so a name can't run code in Excel/Sheets. */
export function csvField(v: unknown): string {
  let s = v === null || v === undefined ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export const CSV_HEADER = [
  "week", "date", "time", "mode", "crew", "jobsite", "foreman", "talk_number", "talk_version", "talk_title_en", "talk_title_es",
  "name", "employee_number", "guest", "language", "quiz_score", "quiz_attempts", "identity_method",
  "signed_at_utc", "gps", "meeting_id", "signature_id", "signature_sha256",
] as const;

/** One row per signature, crew meetings first. UTF-8 with BOM so Excel shows Spanish accents right. */
export function weekCsv(r: WeekRecords): string {
  const time = (iso: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: r.timezone, hour: "numeric", minute: "2-digit" });
  const rows: unknown[][] = [];
  for (const m of r.meetings) {
    for (const s of m.signatures) {
      rows.push([r.week, localDate(s.signed_at, r.timezone), time(s.signed_at), "crew", m.crew, m.jobsite, m.foreman, m.talk_number, m.talk_version,
        m.title_en, m.title_es, s.name, s.employee_number, s.is_guest ? "yes" : "no", s.language, "", "", s.identity_method,
        s.signed_at, s.gps ?? m.gps ?? "", m.id, s.id, s.signature_sha256]);
    }
  }
  for (const s of r.individual) {
    rows.push([r.week, localDate(s.signed_at, r.timezone), time(s.signed_at), "individual", s.crew, "", "", s.talk_number, s.talk_version,
      s.title_en, s.title_es, s.name, s.employee_number, "no", s.language, s.quiz_score ?? "", s.quiz_attempts, s.identity_method,
      s.signed_at, s.gps ?? "", "", s.id, s.signature_sha256]);
  }
  return "﻿" + [CSV_HEADER as readonly unknown[], ...rows].map((row) => row.map(csvField).join(",")).join("\r\n") + "\r\n";
}
