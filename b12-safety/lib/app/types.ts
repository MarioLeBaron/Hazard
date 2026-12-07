/** Data the phone downloads once and keeps in IndexedDB so the talk works with no signal. Client-safe. */
import type { TalkContent } from "@/lib/content/schema";

export type Lang = "en" | "es";

export type WeekTalk = {
  version_id: string;
  talk_id: string;
  number: number;
  slug: string;
  category: string;
  version: number;
  refs: string[];
  content: { en: TalkContent; es: TalkContent };
  quiz_key: number[];
  /** Public video URL per language (file may not exist yet; client checks with HEAD). */
  video: { en: string; es: string };
};

export type HistoryItem = {
  id: string;
  number: number | null;
  title: { en: string; es: string } | null;
  signed_at: string;
  mode: "individual" | "crew";
};

export type Bootstrap = {
  me: { id: string; full_name: string; role: "employee" | "foreman" | "admin"; crew_id: string | null; crew_name: string | null; preferred_language: Lang };
  week: { week_start: string; released: boolean; note: { en: string | null; es: string | null } };
  talk: WeekTalk | null;
  /** True if the user already has an individual or crew signature for this week's talk. */
  signed_this_week: boolean;
  history: HistoryItem[];
  server_time: string;
};

/** Foreman tablet bundle (Crew Sign Mode). */
export type CrewBundle = {
  me: { id: string; full_name: string; role: "employee" | "foreman" | "admin" };
  week: { week_start: string; released: boolean };
  crews: {
    id: string;
    name: string;
    default_jobsite_id: string | null;
    roster: { id: string; full_name: string; preferred_language: Lang }[];
    /** This week's talk for this crew (override wins), or null if none assigned yet. */
    week_talk_id: string | null;
  }[];
  jobsites: { id: string; name: string }[];
  /** Full content for each crew's week talk, so meetings work offline. */
  talks: WeekTalk[];
  /** All active talks (titles only) for "pick a different talk" when online. */
  library: { talk_id: string; number: number; title: { en: string; es: string }; category: string }[];
  server_time: string;
};
