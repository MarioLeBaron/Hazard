import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { PDFDocument } from "pdf-lib";
import { csvField, weekCsv, CSV_HEADER } from "@/lib/reports/csv";
import { meetingSheet, weekPdf, individualSheet } from "@/lib/reports/pdf";
import type { ReportSig, WeekRecords } from "@/lib/reports/types";
import { fakeSignaturePng } from "@/lib/seed/png";

const sig = (p: Partial<ReportSig>): ReportSig => ({
  id: "s1", mode: "crew", meeting_id: "m1", name: "José Hernández", is_guest: false, employee_number: null, crew: "Crew A", language: "es",
  quiz_score: null, quiz_attempts: 1, identity_method: "crew_name_tap", signed_at: "2026-12-07T15:05:00Z", gps: null,
  signature_path: "a.png", signature_sha256: "f".repeat(64), talk_number: 5, talk_version: 1, title_en: "Hearing Protection", title_es: "Protección de los oídos", ...p,
});
const rec = (): WeekRecords => ({
  week: "2026-12-07", timezone: "America/Los_Angeles",
  meetings: [{
    id: "m1", crew: "Crew A", jobsite: "Fresno", foreman: "Ramón Torres", language: "es", started_at: "2026-12-07T15:00:00Z", ended_at: "2026-12-07T15:15:00Z",
    talk_number: 5, talk_version: 1, title_en: "Hearing Protection", title_es: "Protección de los oídos", notes: "Cords by the elevator", gps: "36.7,-119.7",
    signatures: [sig({}), sig({ id: "s2", name: "=HYPERLINK(\"x\")", is_guest: true, identity_method: "guest", signature_path: "b.png" })],
  }],
  individual: [sig({ id: "s3", mode: "individual", meeting_id: null, name: "Mike Johnson", language: "en", quiz_score: 3, quiz_attempts: 2, identity_method: "pin_session", signature_path: "c.png", signed_at: "2026-12-08T01:30:00Z" })],
});

describe("CSV", () => {
  it("quotes commas, quotes and newlines", () => {
    expect(csvField('a,b')).toBe('"a,b"');
    expect(csvField('say "hi"')).toBe('"say ""hi"""');
    expect(csvField("x\ny")).toBe('"x\ny"');
    expect(csvField(null)).toBe("");
  });
  it("neutralises spreadsheet formulas", () => {
    expect(csvField("=1+1")).toBe("'=1+1");
    expect(csvField("+15595550100")).toBe("'+15595550100");
    expect(csvField("@cmd")).toBe("'@cmd");
  });
  it("one row per signature, BOM, header, local dates/times", () => {
    const csv = weekCsv(rec());
    expect(csv.startsWith("﻿")).toBe(true);
    const lines = csv.slice(1).trimEnd().split("\r\n");
    expect(lines).toHaveLength(4);
    expect(lines[0]).toBe(CSV_HEADER.join(","));
    expect(lines[1]).toContain("2026-12-07,7:05 AM,crew,Crew A,Fresno,Ramón Torres,5,1");
    expect(lines[2]).toContain(`"'=HYPERLINK(""x"")"`);
    expect(lines[2]).toContain(",yes,");
    // 01:30Z Dec 8 = 5:30 pm Dec 7 PT
    expect(lines[3]).toContain("2026-12-07,5:30 PM,individual,Crew A");
    expect(lines[3]).toContain(",3,2,pin_session,");
  });
});

describe("PDFs", () => {
  const logo = readFileSync("public/brand/b12-logo.png");
  const imgs = new Map([["a.png", fakeSignaturePng(1)], ["b.png", fakeSignaturePng(2)], ["c.png", fakeSignaturePng(3)]]);
  const now = new Date("2026-12-14T13:00:00Z");
  it("meeting sheet: times in PT, guest flagged, notes carried", () => {
    const sh = meetingSheet(rec().meetings[0], imgs, "America/Los_Angeles", now);
    expect(sh.date).toBe("Mon Dec 7, 2026 · 7:00–7:15 AM");
    expect(sh.rows.map((r) => r.kind)).toEqual(["employee", "guest"]);
    expect(sh.rows[0].signaturePng).toBeDefined();
    expect(sh.notes).toContain("Cords by the elevator");
    expect(sh.generatedAt).toBe("2026-12-14 05:00 PT");
  });
  it("individual sheet shows quiz + try per person", () => {
    const sh = individualSheet(rec().individual, imgs, "2026-12-07", "America/Los_Angeles", now);
    expect(sh.mode).toBe("individual");
    expect(sh.rows[0].note).toContain("quiz 3/3, try 2");
  });
  it("weekly packet = summary + 1 meeting sheet + 1 individual sheet", async () => {
    const bytes = await weekPdf(rec(), imgs, logo, now);
    const doc = await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(3);
    expect(doc.getAuthor()).toBe("B12 Drywall, Inc.");
  });
  it("empty week still makes a 1-page report", async () => {
    const doc = await PDFDocument.load(await weekPdf({ ...rec(), meetings: [], individual: [] }, imgs, logo, now));
    expect(doc.getPageCount()).toBe(1);
  });
});
