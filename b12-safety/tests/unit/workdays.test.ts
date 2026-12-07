import { describe, it, expect } from "vitest";
import { workingDaysBetween, crewCompliance, localDate, weekStart, isWorkingDay } from "@/lib/workdays";

// Jan 2027: Mon 4, Fri 8, Mon 11, Fri 15, Mon 18 (MLK Day), Fri 22, Mon 25
describe("working days (Mon–Fri minus holidays)", () => {
  it("Fri → next Mon = 1", () => expect(workingDaysBetween("2027-01-08", "2027-01-11")).toBe(1));
  it("same day = 0", () => expect(workingDaysBetween("2027-01-05", "2027-01-05")).toBe(0));
  it("to before from = 0", () => expect(workingDaysBetween("2027-01-08", "2027-01-04")).toBe(0));
  it("Mon → Mon two weeks later = 10", () => expect(workingDaysBetween("2027-01-04", "2027-01-18")).toBe(10));
  it("weekends never count", () => expect(workingDaysBetween("2027-01-08", "2027-01-10")).toBe(0));
  it("skips holidays", () => expect(workingDaysBetween("2027-01-04", "2027-01-18", ["2027-01-18"])).toBe(9));
  it("holiday on a weekend changes nothing", () => expect(workingDaysBetween("2027-01-04", "2027-01-11", ["2027-01-09"])).toBe(5));
  it("crosses month and year", () => expect(workingDaysBetween("2026-12-30", "2027-01-04", ["2027-01-01"])).toBe(2));
  it("isWorkingDay", () => {
    expect(isWorkingDay("2027-01-09", new Set())).toBe(false); // Sat
    expect(isWorkingDay("2027-01-18", new Set(["2027-01-18"]))).toBe(false);
    expect(isWorkingDay("2027-01-19", new Set())).toBe(true);
  });
});

describe("crew compliance colour", () => {
  const H = ["2027-01-18"];
  it("never met = red", () => expect(crewCompliance(null, "2027-01-05T18:00:00Z", H)).toEqual({ workingDaysSince: null, status: "red" }));
  it("7 days = green", () => expect(crewCompliance("2027-01-04T16:00:00Z", "2027-01-13T18:00:00Z", []).status).toBe("green"));
  it("8 days = amber", () => expect(crewCompliance("2027-01-04T16:00:00Z", "2027-01-14T18:00:00Z", []).status).toBe("amber"));
  it("10 days = amber (due today), not red", () => {
    const c = crewCompliance("2027-01-04T16:00:00Z", "2027-01-18T18:00:00Z", []);
    expect(c).toEqual({ workingDaysSince: 10, status: "amber" });
  });
  it("11 days = red", () => expect(crewCompliance("2027-01-04T16:00:00Z", "2027-01-19T18:00:00Z", []).status).toBe("red"));
  it("holiday pushes red back a day", () => {
    expect(crewCompliance("2027-01-04T16:00:00Z", "2027-01-19T18:00:00Z", H)).toEqual({ workingDaysSince: 10, status: "amber" });
  });
  it("custom thresholds", () => expect(crewCompliance("2027-01-04T16:00:00Z", "2027-01-12T18:00:00Z", [], { amberDays: 5, redDays: 5 }).status).toBe("red"));
});

describe("timezone edges (America/Los_Angeles)", () => {
  it("11:30 pm Friday PT is Friday, not Saturday UTC", () => {
    expect(localDate("2027-01-09T07:30:00Z")).toBe("2027-01-08"); // = Fri 11:30 pm PST
  });
  it("meeting late Fri PT, checked Mon morning PT = 1 day", () => {
    expect(crewCompliance("2027-01-09T07:30:00Z", "2027-01-11T15:00:00Z", []).workingDaysSince).toBe(1);
  });
  it("handles DST change week (Mar 2027)", () => {
    // DST starts Sun Mar 14 2027
    expect(crewCompliance("2027-03-12T20:00:00Z", "2027-03-15T16:00:00Z", []).workingDaysSince).toBe(1);
  });
});

describe("weekStart", () => {
  it("Mon stays Mon", () => expect(weekStart("2027-01-04")).toBe("2027-01-04"));
  it("Sun goes back to Mon", () => expect(weekStart("2027-01-10")).toBe("2027-01-04"));
  it("Wed goes back to Mon", () => expect(weekStart("2027-01-06")).toBe("2027-01-04"));
});
