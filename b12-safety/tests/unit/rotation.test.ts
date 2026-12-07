import { describe, it, expect } from "vitest";
import { proposedTalkNumber, addWeeks, weekLabel } from "@/lib/rotation";
import { workingDaysBetween, crewCompliance, dueDate } from "@/lib/workdays";

describe("rotation 1 → 52", () => {
  const start = "2027-01-04";
  it("start week = #1", () => expect(proposedTalkNumber(start, start)).toBe(1));
  it("next week = #2", () => expect(proposedTalkNumber("2027-01-11", start)).toBe(2));
  it("week 52 = #52", () => expect(proposedTalkNumber(addWeeks(start, 51), start)).toBe(52));
  it("wraps back to #1 after 52", () => expect(proposedTalkNumber(addWeeks(start, 52), start)).toBe(1));
  it("week before start wraps to #52", () => expect(proposedTalkNumber("2026-12-28", start)).toBe(52));
  it("mid-week date still maps to its Monday's number", () => expect(proposedTalkNumber("2027-01-13", start)).toBe(2));
  it("crosses DST without drift", () => expect(proposedTalkNumber("2027-03-15", start)).toBe(11));
});

describe("week label", () => {
  it("EN same month", () => expect(weekLabel("2026-12-07", "en")).toBe("Dec 7 – 11, 2026"));
  it("ES same month", () => expect(weekLabel("2026-12-07", "es")).toBe("7 – 11 dic 2026"));
  it("EN across months", () => expect(weekLabel("2027-03-29", "en")).toBe("Mar 29 – Apr 2, 2027"));
});

describe("per-crew calendar exceptions", () => {
  it("worked Saturday counts", () => expect(workingDaysBetween("2027-01-08", "2027-01-11", [], { worked: ["2027-01-09"] })).toBe(2));
  it("rain-out day does not count", () => expect(workingDaysBetween("2027-01-04", "2027-01-08", [], { off: ["2027-01-06"] })).toBe(3));
  it("worked holiday counts", () => expect(workingDaysBetween("2027-01-04", "2027-01-18", ["2027-01-18"], { worked: ["2027-01-18"] })).toBe(10));
  it("rain-outs keep a crew from going red", () => {
    const c = crewCompliance("2027-01-04T16:00:00Z", "2027-01-19T18:00:00Z", [], { crewDays: { off: ["2027-01-12"] } });
    expect(c).toEqual({ workingDaysSince: 10, status: "amber" });
  });
});

describe("due date", () => {
  it("Mon meeting → due Mon 2 weeks later", () => expect(dueDate("2027-01-04", 10)).toBe("2027-01-18"));
  it("holiday pushes due date", () => expect(dueDate("2027-01-04", 10, ["2027-01-18"])).toBe("2027-01-19"));
});
