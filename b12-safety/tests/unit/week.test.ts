import { describe, it, expect } from "vitest";
import { computeWeekPlan, whatsappText, type TalkLite, type AssignmentRow } from "@/lib/admin/week";

const talks: TalkLite[] = Array.from({ length: 52 }, (_, i) => ({ id: `t${i + 1}`, number: i + 1, title_en: `Talk ${i + 1}`, title_es: `Charla ${i + 1}` }));
const crews = [{ id: "A", name: "Crew A" }, { id: "B", name: "Crew B" }];
const row = (p: Partial<AssignmentRow>): AssignmentRow => ({ week_start: "2027-01-11", crew_id: null, talk_id: "t2", source: "auto", reason: null, created_at: "2027-01-10T00:00:00Z", ...p });
const plan = (assignments: AssignmentRow[]) =>
  computeWeekPlan({ week: "2027-01-11", rotationStart: "2027-01-04", talks, assignments, crews, release: null });

describe("week plan", () => {
  it("nothing chosen: proposal only", () => {
    const p = plan([]);
    expect(p.proposal?.number).toBe(2);
    expect(p.company).toBeNull();
    expect(p.crews.every((c) => c.talk === null)).toBe(true);
  });
  it("company talk applies to every crew", () => {
    const p = plan([row({})]);
    expect(p.crews.map((c) => c.talk?.number)).toEqual([2, 2]);
  });
  it("latest company row wins", () => {
    const p = plan([row({}), row({ talk_id: "t9", source: "override", reason: "stilts", created_at: "2027-01-10T05:00:00Z" })]);
    expect(p.company).toMatchObject({ number: 9, source: "override", reason: "stilts" });
  });
  it("crew override beats company row even if older", () => {
    const p = plan([row({ crew_id: "B", talk_id: "t7", source: "override", reason: "roof", created_at: "2027-01-09T00:00:00Z" }), row({})]);
    expect(p.crews.map((c) => [c.id, c.talk?.number, !!c.override])).toEqual([["A", 2, false], ["B", 7, true]]);
  });
  it("ignores other weeks", () => {
    expect(plan([row({ week_start: "2027-01-04" })]).company).toBeNull();
  });
});

describe("WhatsApp message", () => {
  it("EN then ES, with link and crew exceptions", () => {
    const txt = whatsappText({ week: "2027-01-11", talk: talks[1], link: "https://x.test", noteEn: "Rain gear!", noteEs: "¡Ropa de lluvia!", crewTalks: [{ crew: "Crew B", talk: talks[6] }] });
    expect(txt).toContain("#02 Talk 2");
    expect(txt).toContain("#02 Charla 2");
    expect(txt).toContain("• Crew B: #07 Talk 7");
    expect(txt).toContain("• Crew B: #07 Charla 7");
    expect(txt.indexOf("Rain gear!")).toBeLessThan(txt.indexOf("¡Ropa de lluvia!"));
    expect(txt.match(/https:\/\/x\.test/g)).toHaveLength(2);
  });
  it("blank notes are left out", () => {
    expect(whatsappText({ week: "2027-01-11", talk: talks[0], link: "L", noteEn: "  " }).split("\n")).toHaveLength(7);
  });
});

import { randomPin, isWeakPin } from "@/lib/admin/pin";
describe("admin-made PINs", () => {
  it("weak ones are flagged", () => ["0000", "1111", "1234", "4321", "6789", "9876"].forEach((p) => expect(isWeakPin(p)).toBe(true)));
  it("normal ones pass", () => ["2580", "1357", "0012", "9021"].forEach((p) => expect(isWeakPin(p)).toBe(false)));
  it("random PINs are 4 digits and never weak", () => {
    for (let i = 0; i < 500; i++) { const p = randomPin(); expect(p).toMatch(/^\d{4}$/); expect(isWeakPin(p)).toBe(false); }
  });
});
