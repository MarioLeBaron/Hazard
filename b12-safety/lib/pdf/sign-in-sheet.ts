import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb } from "pdf-lib";
import { BRAND, addressOneLine, hexToRgb01 } from "@/lib/brand";

/**
 * Branded toolbox-talk sign-in sheet (T8 CCR 1509 training record fields:
 * names, date, topic, trainer). Server-only: pass the logo + signature PNG bytes in.
 * Phase 5 wires this to /api/reports; for now it is used by scripts/sample-pdf.ts and tests.
 */

export type SignInRow = {
  name: string;
  kind: "employee" | "guest";
  /** Local time string as it should print, e.g. "7:04 AM". */
  time: string;
  signaturePng?: Uint8Array;
  note?: string;
};

export type SignInSheet = {
  talkNumber: number;
  talkVersion: number;
  titleEn: string;
  titleEs: string;
  /** Meeting date as it should print, e.g. "Mon, Dec 7, 2026". */
  date: string;
  crew: string;
  jobsite: string;
  foreman: string;
  mode: "crew" | "individual";
  /** Meeting or report id printed in the footer for traceability. */
  recordId: string;
  /** e.g. "2026-12-07 07:31 PT" */
  generatedAt: string;
  /** Hazards discussed / notes (crew meetings) or how it was delivered (individual). */
  notes?: string | null;
  rows: SignInRow[];
};

const PAGE = { w: 612, h: 792, margin: 40 }; // US Letter, points
const RED = rgb(...hexToRgb01(BRAND.colors.red));
const BLACK = rgb(...hexToRgb01(BRAND.colors.black));
const RULE = rgb(...hexToRgb01(BRAND.colors.rule));
const WHITE = rgb(1, 1, 1);

const COLS = [
  { key: "n", label: "#", w: 24 },
  { key: "name", label: "Name / Nombre", w: 170 },
  { key: "kind", label: "Type / Tipo", w: 102 },
  { key: "time", label: "Time / Hora", w: 60 },
  { key: "sig", label: "Signature / Firma", w: 176 },
] as const;
const ROW_H = 40;
const HEADER_BOTTOM = PAGE.h - 258; // y where the table starts on each page
const FOOTER_TOP = 64;

type Fonts = { bold: PDFFont; reg: PDFFont };

/** Trim text so it fits width (pdf-lib does no wrapping). */
function fit(text: string, font: PDFFont, size: number, maxW: number): string {
  if (font.widthOfTextAtSize(text, size) <= maxW) return text;
  let t = text;
  while (t.length > 1 && font.widthOfTextAtSize(t + "…", size) > maxW) t = t.slice(0, -1);
  return t + "…";
}

function drawLetterhead(page: PDFPage, f: Fonts, logo: PDFImage, s: SignInSheet) {
  const { w, h, margin } = PAGE;
  // Logo (keeps aspect ratio), top-left
  const logoH = 64;
  const logoW = (logo.width / logo.height) * logoH;
  page.drawImage(logo, { x: margin, y: h - margin - logoH, width: logoW, height: logoH });

  // Title block, right of logo
  const tx = margin + logoW + 16;
  page.drawText("TOOLBOX TALK SIGN-IN SHEET", { x: tx, y: h - margin - 22, size: 17, font: f.bold, color: BLACK });
  page.drawText("Hoja de firmas – Charla de seguridad", { x: tx, y: h - margin - 40, size: 12, font: f.reg, color: BLACK });
  page.drawText(BRAND.legalName, { x: tx, y: h - margin - 58, size: 10, font: f.bold, color: RED });

  // Red brand rule
  page.drawRectangle({ x: margin, y: h - margin - 76, width: w - margin * 2, height: 4, color: RED });

  // Meeting info grid: pairs share a line; topics get a full line each so they never get cut.
  const top = h - margin - 98;
  const fullW = w - margin * 2;
  const half = fullW / 2;
  const lines: [string, string][][] = [
    [["Talk / Charla", `#${String(s.talkNumber).padStart(2, "0")} (v${s.talkVersion})`], ["Date / Fecha", s.date]],
    [["Topic (EN)", s.titleEn]],
    [["Tema (ES)", s.titleEs]],
    [["Crew / Cuadrilla", s.crew], ["Jobsite / Obra", s.jobsite]],
    [["Trainer / Instructor", s.foreman], ["Mode / Modo", s.mode === "crew" ? "Crew sign / Firma en grupo" : "Individual"]],
  ];
  lines.forEach((cells, li) => {
    const y = top - li * 21;
    const cellW = cells.length === 1 ? fullW : half;
    cells.forEach(([label, value], ci) => {
      const x = margin + ci * half;
      page.drawText(label, { x, y, size: 8, font: f.reg, color: BLACK });
      page.drawText(fit(value, f.bold, 11, cellW - 96), { x: x + 92, y, size: 11, font: f.bold, color: BLACK });
    });
  });
  // Notes: up to 2 wrapped lines, smaller type
  const ny = top - lines.length * 21;
  page.drawText("Notes / Notas", { x: margin, y: ny, size: 8, font: f.reg, color: BLACK });
  wrap(s.notes?.replace(/\s+/g, " ").trim() || "—", f.reg, 9, fullW - 96, 2)
    .forEach((t, i) => page.drawText(t, { x: margin + 92, y: ny - i * 11, size: 9, font: f.reg, color: BLACK }));
}

/** Greedy word wrap; the last allowed line gets an ellipsis if text is left over. */
export function wrap(text: string, font: PDFFont, size: number, maxW: number, maxLines: number): string[] {
  const out: string[] = [];
  let cur = "";
  const words = text.split(" ");
  for (let i = 0; i < words.length; i++) {
    const next = cur ? `${cur} ${words[i]}` : words[i];
    if (font.widthOfTextAtSize(next, size) <= maxW) { cur = next; continue; }
    if (out.length === maxLines - 1) return [...out, fit(words.slice(i).length ? `${cur} ${words.slice(i).join(" ")}` : cur, font, size, maxW)];
    out.push(fit(cur || words[i], font, size, maxW));
    cur = cur ? words[i] : "";
  }
  if (cur) out.push(cur);
  return out.slice(0, maxLines);
}

function drawTableHeader(page: PDFPage, f: Fonts) {
  let x = PAGE.margin;
  const y = HEADER_BOTTOM;
  page.drawRectangle({ x, y: y - 20, width: PAGE.w - PAGE.margin * 2, height: 20, color: BLACK });
  for (const c of COLS) {
    page.drawText(c.label, { x: x + 4, y: y - 14, size: 9, font: f.bold, color: WHITE });
    x += c.w;
  }
}

function drawFooter(page: PDFPage, f: Fonts, s: SignInSheet, pageNo: number, pages: number) {
  const { w, margin } = PAGE;
  page.drawRectangle({ x: margin, y: FOOTER_TOP - 8, width: w - margin * 2, height: 1.5, color: BLACK });
  page.drawText(BRAND.legalName, { x: margin, y: FOOTER_TOP - 22, size: 9, font: f.bold, color: BLACK });
  page.drawText(addressOneLine(), {
    x: margin + f.bold.widthOfTextAtSize(BRAND.legalName, 9) + 8,
    y: FOOTER_TOP - 22,
    size: 9,
    font: f.reg,
    color: BLACK,
  });
  const pg = `Page ${pageNo} of ${pages} · Página ${pageNo} de ${pages}`;
  page.drawText(pg, { x: w - margin - f.reg.widthOfTextAtSize(pg, 8), y: FOOTER_TOP - 22, size: 8, font: f.reg, color: BLACK });
  const meta = `Record ${s.recordId} · Generated ${s.generatedAt} · Supports Cal/OSHA T8 CCR 1509(e) toolbox meetings`;
  page.drawText(fit(meta, f.reg, 7, w - margin * 2), { x: margin, y: FOOTER_TOP - 36, size: 7, font: f.reg, color: BLACK });
}

export async function buildSignInSheetPdf(s: SignInSheet, logoPng: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Toolbox Talk #${s.talkNumber} – ${s.date} – ${s.crew}`);
  doc.setAuthor(BRAND.legalName);
  doc.setProducer("B12 Safety");
  doc.setCreator("B12 Safety");
  const f: Fonts = {
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    reg: await doc.embedFont(StandardFonts.Helvetica),
  };
  const logo = await doc.embedPng(logoPng);

  const rowsPerPage = Math.floor((HEADER_BOTTOM - 20 - FOOTER_TOP) / ROW_H);
  const pageCount = Math.max(1, Math.ceil(s.rows.length / rowsPerPage));

  for (let p = 0; p < pageCount; p++) {
    const page = doc.addPage([PAGE.w, PAGE.h]);
    drawLetterhead(page, f, logo, s);
    drawTableHeader(page, f);
    const slice = s.rows.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    for (let i = 0; i < slice.length; i++) {
      const r = slice[i];
      const yTop = HEADER_BOTTOM - 20 - i * ROW_H;
      const yText = yTop - 24;
      let x = PAGE.margin;
      const n = p * rowsPerPage + i + 1;
      page.drawText(String(n), { x: x + 4, y: yText, size: 10, font: f.reg, color: BLACK });
      x += COLS[0].w;
      page.drawText(fit(r.name, f.bold, 11, COLS[1].w - 8), { x: x + 4, y: yText + (r.note ? 5 : 0), size: 11, font: f.bold, color: BLACK });
      if (r.note) page.drawText(fit(r.note, f.reg, 7, COLS[1].w - 8), { x: x + 4, y: yText - 7, size: 7, font: f.reg, color: BLACK });
      x += COLS[1].w;
      page.drawText(r.kind === "guest" ? "Guest / Visita" : "Employee / Empleado", { x: x + 4, y: yText, size: 8, font: f.reg, color: BLACK });
      x += COLS[2].w;
      page.drawText(r.time, { x: x + 4, y: yText, size: 10, font: f.reg, color: BLACK });
      x += COLS[3].w;
      if (r.signaturePng) {
        const img = await doc.embedPng(r.signaturePng);
        const maxW = COLS[4].w - 12, maxH = ROW_H - 8;
        const scale = Math.min(maxW / img.width, maxH / img.height);
        page.drawImage(img, { x: x + 6, y: yTop - 4 - img.height * scale, width: img.width * scale, height: img.height * scale });
      }
      page.drawLine({ start: { x: PAGE.margin, y: yTop - ROW_H }, end: { x: PAGE.w - PAGE.margin, y: yTop - ROW_H }, thickness: 0.75, color: RULE });
    }
    drawFooter(page, f, s, p + 1, pageCount);
  }
  return doc.save();
}
