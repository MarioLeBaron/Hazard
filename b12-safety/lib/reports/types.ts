/** One signature as it appears in reports (crew or individual). */
export type ReportSig = {
  id: string;
  mode: "crew" | "individual";
  meeting_id: string | null;
  name: string;
  is_guest: boolean;
  employee_number: string | null;
  crew: string | null;
  language: "en" | "es";
  quiz_score: number | null;
  quiz_attempts: number;
  identity_method: string;
  signed_at: string;
  gps: string | null;
  signature_path: string;
  signature_sha256: string;
  talk_number: number;
  talk_version: number;
  title_en: string;
  title_es: string;
};

export type ReportMeeting = {
  id: string;
  crew: string;
  jobsite: string;
  foreman: string;
  language: "en" | "es";
  started_at: string;
  ended_at: string;
  talk_number: number;
  talk_version: number;
  title_en: string;
  title_es: string;
  notes: string | null;
  gps: string | null;
  signatures: ReportSig[];
};

export type WeekRecords = { week: string; timezone: string; meetings: ReportMeeting[]; individual: ReportSig[] };
