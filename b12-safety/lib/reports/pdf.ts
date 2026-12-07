import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { BRAND, addressOneLine, hexToRgb01 } from "@/lib/brand";
import { buildSignInSheetPdf, type SignInRow, type SignInSheet } from "@/lib/pdf/sign-in-sheet";
import { weekLabel } from "@/lib/rotation";
import type { ReportMeeting, ReportSig, WeekRecords } from "./types";

const fmtDate = (iso: string, tz: string) => new Date(iso).toLocaleDateString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", year: "numeric" });
const fmtTime = (iso: string, tz: string) => new Date(iso).toLocaleTimeString("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" });
export const generatedStamp = (now: Date, tz: string) =>
  `${now.toLocaleString("sv-SE", { timeZone: tz }).slice(0, 16)} ${tz === "America/Los_Angeles" ? "PT" : tz}`;

export function meetingSheet(m: ReportMeeting, images: Map<string, Uint8Array>, tz: string, now: Date): SignInSheet {
  const start = fmtTime(m.started_at, tz), end = fmtTime(m.ended_at, tz);
  const sameHalf = start.slice(-2) === end.slice(-2);
  const range = sameHalf ? `${start.slice(0, -3)}–${end}` : `${start}–${end}`;
  const day = new Date(m.started_at).toLocaleDateString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric", year: "numeric" });
  return {
    talkNumber: m.talk_number, talkVersion: m.talk_version, titleEn: m.title_en, titleEs: m.title_es,
    date: `${day.replace(/,(?= \w{3} )/, "")} · ${range}`, crew: m.crew, jobsite: m.jobsite, foreman: m.foreman, mode: "crew",
    recordId: m.id, generatedAt: generatedStamp(now, tz),
    notes: [m.notes ? `Hazards discussed: ${m.notes}` : null, `Presented in ${m.language === "es" ? "Spanish" : "English"}`, m.gps ? `GPS ${m.gps}` : null].filter(Boolean).join(" · "),
    rows: m.signatures.map((s): SignInRow => ({
      name: s.name, kind: s.is_guest ? "guest" : "employee", time: fmtTime(s.signed_at, tz), signaturePng: images.get(s.signature_path),
      note: s.is_guest ? "Guest – not on roster / Visita" : undefined,
    })),
  };
}

/** Individual (own phone) sign-offs for one talk version, one sheet. */
export function individualSheet(sigs: ReportSig[], images: Map<string, Uint8Array>, week: string, tz: string, now: Date): SignInSheet {
  const f = sigs[0];
  return {
    talkNumber: f.talk_number, talkVersion: f.talk_version, titleEn: f.title_en, titleEs: f.title_es,
    date: `Week of ${weekLabel(week, "en")}`, crew: "All crews (own phone)", jobsite: "—", foreman: "Self-paced in B12 Safety app", mode: "individual",
    recordId: `week-${week}-talk-${f.talk_number}-v${f.talk_version}`, generatedAt: generatedStamp(now, tz),
    notes: "Read or watched the talk, passed the 3-question quiz (3 of 3 correct), then signed",
    rows: sigs.map((s) => ({
      name: s.name, kind: "employee", time: fmtTime(s.signed_at, tz), signaturePng: images.get(s.signature_path),
      note: `${new Date(s.signed_at).toLocaleDateString("en-US", { timeZone: tz, weekday: "short", month: "short", day: "numeric" })} · ${s.crew ?? "no crew"} · quiz ${s.quiz_score ?? "?"}/3, try ${s.quiz_attempts}`,
    })),
  };
}

const RED = rgb(...hexToRgb01(BRAND.colors.red));
const BLACK = rgb(...hexToRgb01(BRAND.colors.black));

/** Weekly packet: summary page, then every crew meeting sheet, then own-phone sign-offs by talk. */
export async function weekPdf(r: WeekRecords, images: Map<string, Uint8Array>, logoPng: Uint8Array, now: Date): Promise<Uint8Array> {
  const out = await PDFDocument.create();
  out.setTitle(`Toolbox talks – week of ${weekLabel(r.week, "en")}`);
  out.setAuthor(BRAND.legalName);
  out.setCreator("B12 Safety");
  out.setProducer("B12 Safety");

  // --- summary page
  const page = out.addPage([612, 792]);
  const bold = await out.embedFont(StandardFonts.HelveticaBold), reg = await out.embedFont(StandardFonts.Helvetica);
  const logo = await out.embedPng(logoPng);
  const lh = 64, lw = (logo.width / logo.height) * lh;
  page.drawImage(logo, { x: 40, y: 792 - 40 - lh, width: lw, height: lh });
  page.drawText("WEEKLY TOOLBOX TALK REPORT", { x: 40 + lw + 16, y: 792 - 62, size: 17, font: bold, color: BLACK });
  page.drawText(`Reporte semanal – week of ${weekLabel(r.week, "en")}`, { x: 40 + lw + 16, y: 792 - 80, size: 12, font: reg, color: BLACK });
  page.drawText(BRAND.legalName, { x: 40 + lw + 16, y: 792 - 98, size: 10, font: bold, color: RED });
  page.drawRectangle({ x: 40, y: 792 - 116, width: 532, height: 4, color: RED });
  let y = 792 - 146;
  const line = (t: string, size = 11, f = reg, x = 40) => {
    let s = t;
    while (s.length > 1 && f.widthOfTextAtSize(s, size) > 532) s = s.slice(0, -2) + "…";
    page.drawText(s, { x, y, size, font: f, color: BLACK });
    y -= size + 7;
  };
  const crewSigs = r.meetings.reduce((n, m) => n + m.signatures.length, 0);
  const guests = r.meetings.reduce((n, m) => n + m.signatures.filter((s) => s.is_guest).length, 0);
  line("Summary / Resumen", 13, bold);
  line(`Crew meetings (foreman-led, T8 CCR 1509(e)): ${r.meetings.length}`);
  line(`Crew sign-ins: ${crewSigs} (guests: ${guests})`);
  line(`Own-phone sign-offs (quiz 3/3): ${r.individual.length}`);
  y -= 8;
  line("Crew meetings / Juntas", 13, bold);
  if (!r.meetings.length) line("No crew meetings recorded this week.");
  for (const m of r.meetings) {
    if (y < 90) break;
    line(`${fmtDate(m.started_at, r.timezone)} ${fmtTime(m.started_at, r.timezone)} · ${m.crew} · #${m.talk_number} · ${m.signatures.length} signed · ${m.foreman}`, 9);
  }
  page.drawText(`${BRAND.legalName} · ${addressOneLine()}`, { x: 40, y: 42, size: 8, font: reg, color: BLACK });
  page.drawText(`Generated ${generatedStamp(now, r.timezone)} · Supports Cal/OSHA T8 CCR 1509(e) toolbox meeting records`, { x: 40, y: 30, size: 7, font: reg, color: BLACK });

  // --- sheets
  const sheets: SignInSheet[] = r.meetings.map((m) => meetingSheet(m, images, r.timezone, now));
  const byTalk = new Map<string, ReportSig[]>();
  for (const s of r.individual) {
    const k = `${s.talk_number}-${s.talk_version}`;
    byTalk.set(k, [...(byTalk.get(k) ?? []), s]);
  }
  for (const group of [...byTalk.values()].sort((a, b) => a[0].talk_number - b[0].talk_number)) sheets.push(individualSheet(group, images, r.week, r.timezone, now));
  for (const sh of sheets) {
    const doc = await PDFDocument.load(await buildSignInSheetPdf(sh, logoPng));
    for (const p of await out.copyPages(doc, doc.getPageIndices())) out.addPage(p);
  }
  return out.save();
}
