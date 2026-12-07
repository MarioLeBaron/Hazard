import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { BRAND, addressOneLine, hexToRgb01 } from "@/lib/brand";
import { buildSignInSheetPdf, type SignInSheet } from "@/lib/pdf/sign-in-sheet";
import { fakeSignaturePng } from "@/lib/seed/png";

const logo = readFileSync(join(import.meta.dirname, "../..", BRAND.logoFile));
const base: SignInSheet = {
  talkNumber: 27, talkVersion: 1, titleEn: "Heat Illness Prevention – Outdoor",
  titleEs: "Prevención de enfermedades por calor – Afuera", date: "Mon, Dec 7, 2026",
  crew: "Crew A – Framing", jobsite: "Fresno Medical Office – TI", foreman: "Ramón Torres",
  mode: "crew", recordId: "T-1", generatedAt: "2026-12-07 07:31 PT", rows: [],
};
const rows = (n: number) => Array.from({ length: n }, (_, i) => ({
  name: `Trabajador Ñúñez ${i + 1}`, kind: "employee" as const, time: "7:00 AM", signaturePng: fakeSignaturePng(i),
}));

describe("brand", () => {
  it("uses the legal name and address from the letterhead", () => {
    expect(BRAND.legalName).toBe("B12 Drywall, Inc.");
    expect(addressOneLine()).toBe("11467 Sunrise Gold Circle, Suite 8, Rancho Cordova, CA 95742");
  });
  it("logo file is a PNG", () => {
    expect([...logo.subarray(1, 4)].map((c) => String.fromCharCode(c)).join("")).toBe("PNG");
  });
  it("parses hex colors", () => {
    expect(hexToRgb01("#FC0009").map((v) => Math.round(v * 255))).toEqual([252, 0, 9]);
    expect(() => hexToRgb01("red")).toThrow();
  });
});

describe("sign-in sheet PDF", () => {
  it("is branded with the legal name and handles Spanish accents", async () => {
    const doc = await PDFDocument.load(await buildSignInSheetPdf({ ...base, rows: rows(3) }, logo));
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getAuthor()).toBe(BRAND.legalName);
    expect(doc.getTitle()).toContain("Toolbox Talk #27");
  });
  it("empty meeting still produces one page", async () => {
    const doc = await PDFDocument.load(await buildSignInSheetPdf(base, logo));
    expect(doc.getPageCount()).toBe(1);
  });
  it("paginates long crews (11 rows per page)", async () => {
    const doc = await PDFDocument.load(await buildSignInSheetPdf({ ...base, rows: rows(25) }, logo));
    expect(doc.getPageCount()).toBe(3);
  });
});

import { wrap } from "@/lib/pdf/sign-in-sheet";
import { PDFDocument as PD, StandardFonts as SF } from "pdf-lib";
describe("note wrapping", () => {
  it("wraps to 2 lines and ends with … when too long", async () => {
    const f = await (await PD.create()).embedFont(SF.Helvetica);
    const txt = "Hazards discussed: cords across the hallway by the elevator and open shaft on level 2, plus the scissor lift parked on the ramp near the loading dock which needs chocks";
    const lines = wrap(txt, f, 9, 200, 2);
    expect(lines).toHaveLength(2);
    expect(lines.every((l) => f.widthOfTextAtSize(l, 9) <= 200)).toBe(true);
    expect(lines[1].endsWith("…")).toBe(true);
    expect(wrap("short note", f, 9, 200, 2)).toEqual(["short note"]);
  });
});
