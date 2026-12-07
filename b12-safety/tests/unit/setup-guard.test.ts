import { describe, it, expect } from "vitest";
import { isFictionalPhone, adminStepBlocked, demoStepBlocked } from "@/lib/auth/setup-guard";

const demoAdmin = { phone: "+15595550100", role: "admin", active: true };
const e2e = { phone: "+15551234567", role: "employee", active: true };
const real = { phone: "+19165551234", role: "employee", active: true };

describe("/setup guards (security review #6)", () => {
  it("knows fictional phones", () => {
    expect(isFictionalPhone("+15595550100")).toBe(true);
    expect(isFictionalPhone("+15595550199")).toBe(true);
    expect(isFictionalPhone("+15551234567")).toBe(true);
    expect(isFictionalPhone("+15595550200")).toBe(false);
    expect(isFictionalPhone("+19165551234")).toBe(false);
  });
  it("first-admin step: open on empty/demo systems, closed once a real active admin exists", () => {
    expect(adminStepBlocked([])).toBeNull();
    expect(adminStepBlocked([demoAdmin, e2e, real])).toBeNull();
    expect(adminStepBlocked([{ ...real, role: "admin", active: false }])).toBeNull();
    expect(adminStepBlocked([{ ...real, role: "admin" }])).toMatch(/already exists/);
  });
  it("demo step: refused once any real person exists", () => {
    expect(demoStepBlocked([demoAdmin, e2e])).toBeNull();
    expect(demoStepBlocked([demoAdmin, real])).toMatch(/Real people/);
  });
});
