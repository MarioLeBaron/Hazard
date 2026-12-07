import { describe, it, expect } from "vitest";
import { normalizePhone, phoneToAuthEmail, isValidPin } from "@/lib/auth/phone";

describe("phone + PIN helpers", () => {
  it("normalizes US numbers", () => {
    expect(normalizePhone("(559) 555-0111")).toBe("+15595550111");
    expect(normalizePhone("1 559 555 0111")).toBe("+15595550111");
    expect(normalizePhone("+52 614 123 4567")).toBe("+526141234567");
  });
  it("rejects junk", () => {
    expect(normalizePhone("555-0111")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });
  it("maps phone to an internal auth email", () => expect(phoneToAuthEmail("+15595550111", "x.invalid")).toBe("p15595550111@x.invalid"));
  it("PIN must be exactly 4 digits", () => {
    expect(isValidPin("0420")).toBe(true);
    expect(isValidPin("123")).toBe(false);
    expect(isValidPin("12a4")).toBe(false);
  });
});
