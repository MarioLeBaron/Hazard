import Link from "next/link";
import { headers } from "next/headers";
import { adminDict } from "@/lib/admin/guard";
import { loadWeekPlan } from "@/lib/admin/load";
import { whatsappText, type TalkLite } from "@/lib/admin/week";
import { addWeeks, weekLabel } from "@/lib/rotation";
import { userClient } from "@/lib/supabase/server";
import { localDate, weekStart } from "@/lib/workdays";
import { ActionForm, Submit } from "@/components/admin/ActionForm";
import { CopyBox } from "@/components/admin/CopyBox";
import { chooseCompanyTalk, chooseCrewTalk, sendWeek } from "../actions";

async function appLink() {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

const input = "min-h-12 rounded-lg border-2 border-ink bg-white px-3";

export default async function WeekPage({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { a, lang } = await adminDict();
  const sb = await userClient();
  const { data: s } = await sb.from("company_settings").select("timezone").eq("id", 1).single();
  const thisWeek = weekStart(localDate(new Date(), s?.timezone ?? "America/Los_Angeles"));
  const w = (await searchParams).w;
  const week = w && /^\d{4}-\d{2}-\d{2}$/.test(w) ? weekStart(w) : thisWeek;
  const { talks, plan } = await loadWeekPlan(sb, week);
  const title = (t: TalkLite) => `#${String(t.number).padStart(2, "0")} ${lang === "es" ? t.title_es : t.title_en}`;
  const chosen = plan.company ?? plan.proposal;
  const link = await appLink();
  const crewTalks = plan.crews.filter((c) => c.override && c.talk).map((c) => ({ crew: c.name, talk: c.talk! }));
  const tag = week === thisWeek ? a.thisWeek : week === addWeeks(thisWeek, 1) ? a.nextWeek : null;

  const TalkSelect = ({ name, value }: { name: string; value?: string }) => (
    <select name={name} defaultValue={value} className={`${input} min-w-0 flex-1`} aria-label={a.chooseTalk} required>
      {talks.map((t) => <option key={t.id} value={t.id}>{title(t)}</option>)}
    </select>
  );

  return (
    <main className="flex flex-col gap-5" data-testid="week-page">
      <div className="grid grid-cols-2 items-center gap-2 sm:grid-cols-[auto_1fr_auto]">
        <h1 className="col-span-2 text-center text-xl font-black sm:order-2 sm:col-span-1">
          {a.weekOf} {weekLabel(week, lang)}{tag && <span className="ml-2 whitespace-nowrap rounded-full bg-ink px-2 py-0.5 text-sm text-white">{tag}</span>}
        </h1>
        <Link href={`/admin/week?w=${addWeeks(week, -1)}`} className="justify-self-start rounded-lg border-2 border-ink px-3 py-2 font-bold sm:order-1">{a.prevWeek}</Link>
        <Link href={`/admin/week?w=${addWeeks(week, 1)}`} className="justify-self-end rounded-lg border-2 border-ink px-3 py-2 font-bold sm:order-3" data-testid="next-week">{a.nextWeekBtn}</Link>
      </div>

      <section className="flex flex-col gap-3 rounded-xl border-4 border-ink p-4">
        <p className="text-sm">{a.proposal}: <b data-testid="proposal">{plan.proposal ? title(plan.proposal) : "—"}</b></p>
        <h2 className="text-lg font-black">{a.companyTalk}</h2>
        <p className="text-2xl font-black" data-testid="company-talk">
          {plan.company ? title(plan.company) : <span className="text-neutral-500">{a.notChosen}</span>}
          {plan.company && (
            <span className="ml-2 align-middle text-sm font-bold text-neutral-700">
              ({plan.company.source === "auto" ? a.autoLabel : `${a.overrideLabel}: ${plan.company.reason}`})
            </span>
          )}
        </p>
        {!plan.company && plan.proposal && (
          <ActionForm action={chooseCompanyTalk} className="flex flex-wrap gap-2">
            <input type="hidden" name="week" value={week} />
            <input type="hidden" name="talk_id" value={plan.proposal.id} />
            <Submit className="bg-safety" testId="use-proposal">{a.useProposal}</Submit>
          </ActionForm>
        )}
        <details>
          <summary className="cursor-pointer font-bold underline" data-testid="change-company">{a.change}</summary>
          <ActionForm key={`${plan.company?.id}-${plan.company?.reason}`} action={chooseCompanyTalk} className="mt-2 flex flex-wrap gap-2" testId="company-form">
            <input type="hidden" name="week" value={week} />
            <TalkSelect name="talk_id" value={chosen?.id} />
            <input name="reason" placeholder={a.reasonPh} aria-label={a.reason} className={`${input} w-full min-w-0 basis-full`} />
            <Submit className="bg-safety">{a.save}</Submit>
          </ActionForm>
        </details>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-black">{a.perCrew}</h2>
        <ul className="flex flex-col divide-y-2 divide-neutral-200 rounded-xl border-2 border-ink">
          {plan.crews.map((c) => (
            <li key={c.id} className="flex flex-col gap-2 p-3" data-testid={`crew-week-${c.id}`}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-bold">{c.name}</span>
                <span data-testid="crew-talk">
                  {c.talk ? title(c.talk) : a.notChosen}
                  <span className="ml-2 text-sm text-neutral-700">{c.override ? `(${a.overridden}: ${c.override.reason})` : `(${a.sameAsCompany})`}</span>
                </span>
              </div>
              <details>
                <summary className="cursor-pointer text-sm font-bold underline">{a.overrideFor}</summary>
                <ActionForm key={`${c.id}-${c.talk?.id}-${c.override?.reason}`} action={chooseCrewTalk} className="mt-2 flex flex-wrap gap-2" testId={`crew-override-${c.id}`}>
                  <input type="hidden" name="week" value={week} />
                  <input type="hidden" name="crew_id" value={c.id} />
                  <TalkSelect name="talk_id" value={c.talk?.id ?? chosen?.id} />
                  <input name="reason" placeholder={a.reasonPh} aria-label={a.reason} required className={`${input} w-full min-w-0 basis-full`} />
                  <Submit className="bg-safety">{a.save}</Submit>
                </ActionForm>
              </details>
            </li>
          ))}
        </ul>
      </section>

      <section className="flex flex-col gap-3 rounded-xl border-4 border-ink bg-neutral-50 p-4">
        {plan.sent ? (
          <p className="rounded-lg bg-ok p-3 text-lg font-black text-white" data-testid="sent-status">
            ✓ {a.sentAt} {new Date(plan.sent.at).toLocaleString(lang === "es" ? "es-MX" : "en-US", { timeZone: s?.timezone ?? "America/Los_Angeles", weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
            {plan.sent.by && ` ${a.sentBy} ${plan.sent.by}`}
          </p>
        ) : (
          <ActionForm action={sendWeek} className="flex flex-col gap-2" testId="send-form">
            <p className="text-sm">{a.sendHelp}</p>
            <input type="hidden" name="week" value={week} />
            <label className="flex flex-col gap-1 text-sm font-bold">{a.noteEn}<input name="note_en" className={input} /></label>
            <label className="flex flex-col gap-1 text-sm font-bold">{a.noteEs}<input name="note_es" className={input} /></label>
            <Submit className="min-h-16 bg-safety text-xl" testId="send-week">
              {week === thisWeek ? a.send : a.sendNext}{chosen ? `: ${title(chosen)}` : ""}
            </Submit>
          </ActionForm>
        )}
        {chosen && (
          <>
            <h2 className="text-lg font-black">{a.whatsapp}</h2>
            <CopyBox text={whatsappText({ week, talk: chosen, link, noteEn: plan.sent?.note_en, noteEs: plan.sent?.note_es, crewTalks })}
              copyLabel={a.copy} copiedLabel={a.copied} waLabel={a.openWhatsapp} />
          </>
        )}
      </section>
    </main>
  );
}
