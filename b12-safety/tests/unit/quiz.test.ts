import { describe, expect, it } from "vitest";
import { firstWrong, passed, score } from "@/lib/quiz";

describe("quiz gate (client side; DB trigger re-checks)", () => {
  const key = [2, 0, 1];
  it("3/3 passes", () => {
    expect(score([2, 0, 1], key)).toBe(3);
    expect(passed([2, 0, 1], key)).toBe(true);
  });
  it("2/3 does not pass — sign stays locked", () => {
    expect(score([2, 0, 0], key)).toBe(2);
    expect(passed([2, 0, 0], key)).toBe(false);
    expect(firstWrong([2, 0, 0], key)).toBe(2);
  });
  it("unanswered questions never count", () => {
    expect(passed([2, 0, null], key)).toBe(false);
    expect(score([null, null, null], key)).toBe(0);
  });
  it("wrong length never passes", () => {
    expect(passed([2, 0], key)).toBe(false);
  });
});
