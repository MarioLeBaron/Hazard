import { describe, it, expect } from "vitest";
import { freshDb } from "./harness";
import { BRAND, addressOneLine } from "@/lib/brand";

describe("company_settings brand defaults", () => {
  it("database matches lib/brand.ts (legal name, address, logo)", async () => {
    const db = await freshDb();
    const r = (await db.query<{ company_name: string; legal_name: string; address_line: string; logo_path: string }>(
      "select company_name, legal_name, address_line, logo_path from public.company_settings where id = 1",
    )).rows[0];
    expect(r).toEqual({
      company_name: BRAND.shortName,
      legal_name: BRAND.legalName,
      address_line: addressOneLine(),
      logo_path: BRAND.logoPublicPath,
    });
  });
});
