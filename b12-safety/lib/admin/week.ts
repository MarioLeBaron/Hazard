import { proposedTalkNumber, weekLabel } from "@/lib/rotation";
import type { ISODate } from "@/lib/workdays";

export type TalkLite = { id: string; number: number; title_en: string; title_es: string };
export type AssignmentRow = { week_start: ISODate; crew_id: string | null; talk_id: string; source: "auto" | "override"; reason: string | null; created_at: string };

export type WeekPlan = {
  week: ISODate;
  proposal: TalkLite | null;
  /** Latest company-wide row, or null if nothing chosen yet. */
  company: (TalkLite & { source: "auto" | "override"; reason: string | null }) | null;
  crews: { id: string; name: string; talk: TalkLite | null; override: { reason: string | null } | null }[];
  sent: { at: string; by: string | null; note_en: string | null; note_es: string | null } | null;
};

/** Same rule as SQL effective_talk(): latest crew override, else latest company-wide row. */
export function computeWeekPlan(input: {
  week: ISODate;
  rotationStart: ISODate;
  talks: TalkLite[];
  assignments: AssignmentRow[];
  crews: { id: string; name: string }[];
  release: WeekPlan["sent"];
}): WeekPlan {
  const byId = new Map(input.talks.map((t) => [t.id, t]));
  const byNum = new Map(input.talks.map((t) => [t.number, t]));
  const rows = input.assignments.filter((a) => a.week_start === input.week).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const companyRow = rows.find((r) => r.crew_id === null) ?? null;
  const company = companyRow && byId.get(companyRow.talk_id)
    ? { ...byId.get(companyRow.talk_id)!, source: companyRow.source, reason: companyRow.reason }
    : null;
  return {
    week: input.week,
    proposal: byNum.get(proposedTalkNumber(input.week, input.rotationStart)) ?? null,
    company,
    crews: input.crews.map((c) => {
      const o = rows.find((r) => r.crew_id === c.id);
      return {
        id: c.id,
        name: c.name,
        talk: o ? byId.get(o.talk_id) ?? null : company,
        override: o ? { reason: o.reason } : null,
      };
    }),
    sent: input.release,
  };
}

/** Copy-ready WhatsApp message, English first then Spanish (crews are mixed). */
export function whatsappText(p: { week: ISODate; talk: TalkLite; link: string; noteEn?: string | null; noteEs?: string | null; crewTalks?: { crew: string; talk: TalkLite }[] }): string {
  const n = String(p.talk.number).padStart(2, "0");
  const extra = (lang: "en" | "es") =>
    (p.crewTalks ?? []).map((c) => `• ${c.crew}: #${String(c.talk.number).padStart(2, "0")} ${lang === "es" ? c.talk.title_es : c.talk.title_en}`);
  const en = [
    `🦺 B12 Safety – week of ${weekLabel(p.week, "en")}`,
    `This week's toolbox talk: #${n} ${p.talk.title_en}`,
    ...(p.crewTalks?.length ? ["Different talk for:", ...extra("en")] : []),
    ...(p.noteEn?.trim() ? [p.noteEn.trim()] : []),
    `Open the app, watch or read, take the 3-question quiz and sign: ${p.link}`,
  ];
  const es = [
    `🦺 Seguridad B12 – semana del ${weekLabel(p.week, "es")}`,
    `Charla de seguridad de esta semana: #${n} ${p.talk.title_es}`,
    ...(p.crewTalks?.length ? ["Charla diferente para:", ...extra("es")] : []),
    ...(p.noteEs?.trim() ? [p.noteEs.trim()] : []),
    `Abre la app, mira o lee, contesta las 3 preguntas y firma: ${p.link}`,
  ];
  return [...en, "", ...es].join("\n");
}
