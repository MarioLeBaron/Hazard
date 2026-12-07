import { describe, expect, it } from "vitest";
import { afterAttempt, isLocked, minutesLeft, MAX_ATTEMPTS, type PinState } from "@/lib/auth/lockout";

const t0 = new Date("2026-12-07T15:00:00Z");
const fresh: PinState = { failed_attempts: 0, locked_until: null };
const min = (n: number) => new Date(t0.getTime() + n * 60_000);

describe("PIN lockout (D2: 5 wrong → 15 min)", () => {
  it("locks on the 5th wrong PIN, not before", () => {
    expect(MAX_ATTEMPTS).toBe(5);
    let s = fresh;
    for (let i = 1; i < 5; i++) {
      s = afterAttempt(s, false, t0);
      expect(isLocked(s, t0)).toBe(false);
      expect(s.failed_attempts).toBe(i);
    }
    s = afterAttempt(s, false, t0);
    expect(isLocked(s, t0)).toBe(true);
    expect(minutesLeft(s, t0)).toBe(15);
  });
  it("stays locked for 15 minutes, then unlocks", () => {
    let s = fresh;
    for (let i = 0; i < 5; i++) s = afterAttempt(s, false, t0);
    expect(isLocked(s, min(14))).toBe(true);
    expect(minutesLeft(s, min(14))).toBe(1);
    expect(isLocked(s, min(15))).toBe(false);
  });
  it("after the lock expires, the count starts over", () => {
    let s = fresh;
    for (let i = 0; i < 5; i++) s = afterAttempt(s, false, t0);
    s = afterAttempt(s, false, min(16));
    expect(s.failed_attempts).toBe(1);
    expect(isLocked(s, min(16))).toBe(false);
  });
  it("a correct PIN resets everything", () => {
    let s = afterAttempt(afterAttempt(fresh, false, t0), false, t0);
    s = afterAttempt(s, true, t0);
    expect(s).toEqual(fresh);
  });
});
