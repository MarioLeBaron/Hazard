import { describe, it, expect } from "vitest";
import { computeDashboard, type DashRaw } from "@/lib/admin/dashboard";

const base = (): DashRaw => ({
  settings: { timezone: "America/Los_Angeles", overdue_amber_days: 8, overdue_red_days: 10 },
  holidays: [],
  crews: [
    { id: "A", name: "Crew A", foreman_name: "Ramón", jobsite_name: "Fresno" },
    { id: "B", name: "Crew B", foreman_name: "Ramón", jobsite_name: "Clovis" },
    { id: "C", name: "Crew C", foreman_name: null, jobsite_name: null },
  ],
  crewDays: [],
  people: [
    { id: "boss", full_name: "Laura", role: "admin", crew_id: null, phone: "+15595550100" },
    { id: "a1", full_name: "José", role: "employee", crew_id: "A", phone: "+15595550111" },
    { id: "a2", full_name: "Mike", role: "employee", crew_id: "A", phone: "+15595550112" },
    { id: "b1", full_name: "Carlos", role: "employee", crew_id: "B", phone: "+15595550114" },
    { id: "f1", full_name: "Ramón", role: "foreman", crew_id: null, phone: "+15595550101" },
    { id: "f2", full_name: "Idle Foreman", role: "foreman", crew_id: null, phone: "+15595550102" },
  ],
  meetings: [
    { id: "m1", crew_id: "A", foreman_id: "f1", started_at: "2027-01-18T15:00:00Z", talk_number: 3 }, // Mon this week
    { id: "m0", crew_id: "A", foreman_id: "f1", started_at: "2027-01-11T15:00:00Z", talk_number: 2 },
    { id: "m2", crew_id: "B", foreman_id: "f1", started_at: "2026-12-30T15:00:00Z", talk_number: 1 },
  ],
  signatures: [
    { employee_id: "a1", signed_at: "2027-01-18T15:05:00Z", mode: "crew", quiz_attempts: 1, meeting_id: "m1" },
    { employee_id: null, signed_at: "2027-01-18T15:06:00Z", mode: "crew", quiz_attempts: 1, meeting_id: "m1" },
    { employee_id: "b1", signed_at: "2026-12-30T15:05:00Z", mode: "crew", quiz_attempts: 1, meeting_id: "m2" },
    { employee_id: "a2", signed_at: "2027-01-12T17:00:00Z", mode: "individual", quiz_attempts: 1, meeting_id: null },
    { employee_id: "a2", signed_at: "2027-01-05T17:00:00Z", mode: "individual", quiz_attempts: 3, meeting_id: null },
  ],
  openHazards: 2,
});
const NOW = new Date("2027-01-20T19:00:00Z"); // Wed Jan 20, 11 am PT

describe("dashboard", () => {
  it("crew colours + order (red first, worst first)", () => {
    const d = computeDashboard(base(), NOW);
    expect(d.crews.map((c) => [c.id, c.status])).toEqual([["C", "red"], ["B", "red"], ["A", "green"]]);
    expect(d.counts).toEqual({ red: 2, amber: 0, green: 1 });
  });
  it("crew A details", () => {
    const a = computeDashboard(base(), NOW).crews.find((c) => c.id === "A")!;
    expect(a).toMatchObject({ workingDaysSince: 2, lastTalkNumber: 3, members: 2, signedThisWeek: 1, metThisWeek: true, dueBy: "2027-02-01" });
  });
  it("crew B: holidays push the count down", () => {
    const raw = base();
    expect(computeDashboard(raw, NOW).crews.find((c) => c.id === "B")!.workingDaysSince).toBe(15); // Dec 31, Jan 1, 4–8, 11–15, 18–20
    raw.holidays = ["2027-01-01", "2027-01-18"];
    expect(computeDashboard(raw, NOW).crews.find((c) => c.id === "B")!.workingDaysSince).toBe(13);
  });
  it("crew with no meetings ever is red with no due date", () => {
    expect(computeDashboard(base(), NOW).crews.find((c) => c.id === "C")).toMatchObject({ status: "red", workingDaysSince: null, dueBy: null, lastMeetingAt: null });
  });
  it("overdue people: not admins; > red days or never", () => {
    const d = computeDashboard(base(), NOW);
    expect(d.overdue.map((p) => [p.id, p.workingDaysSince])).toEqual([["f2", null], ["b1", 15]]);
  });
  it("rain-out days keep a person off the overdue list", () => {
    const raw = base();
    raw.crewDays = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"].map((date) => ({ crew_id: "B", date, worked: false }));
    expect(computeDashboard(raw, NOW).overdue.map((p) => p.id)).toEqual(["f2"]);
    expect(computeDashboard(raw, NOW).crews.find((c) => c.id === "B")!.status).toBe("amber");
  });
  it("leading a meeting counts for the foreman", () => {
    expect(computeDashboard(base(), NOW).overdue.find((p) => p.id === "f1")).toBeUndefined();
  });
  it("stats: first-try %, guests, meetings, hazards", () => {
    expect(computeDashboard(base(), NOW).stats).toEqual({
      days: 30, meetings: 3, crewSignatures: 3, individualSignatures: 2, firstTryPassPct: 50, guests: 1, openHazards: 2,
    });
  });
  it("no individual signatures → pass rate null, not 0", () => {
    const raw = base();
    raw.signatures = raw.signatures.filter((s) => s.mode === "crew");
    expect(computeDashboard(raw, NOW).stats.firstTryPassPct).toBeNull();
  });
});
