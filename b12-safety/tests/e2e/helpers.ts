import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { serviceClient } from "../../scripts/env";
import { phoneToAuthEmail } from "@/lib/auth/phone";
import type { Browser, BrowserContext, Page } from "playwright";

export const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3124";
export const admin = () => serviceClient();

export { chromium } from "playwright";


/** Fresh employee per test run (records are append-only, so we never reuse people). Never joins demo crews. */
export async function makeEmployee(opts: { crew?: string | null; role?: "employee" | "foreman" | "admin"; lang?: "en" | "es" } = {}) {
  const sb = admin();
  const digits = `555${crypto.randomInt(1_000_000, 9_999_999)}`; // +1 555 xxx xxxx: fictional
  const phone = `+1${digits}`;
  const pin = String(crypto.randomInt(1000, 9999));
  const { data, error } = await sb.auth.admin.createUser({ email: phoneToAuthEmail(phone), email_confirm: true, password: crypto.randomBytes(24).toString("base64url") });
  if (error || !data.user) throw error ?? new Error("createUser");
  const id = data.user.id;
  const name = `E2E ${digits.slice(-4)}`;
  const p = await sb.from("profiles").insert({ id, full_name: name, phone, role: opts.role ?? "employee", crew_id: opts.crew ?? null, preferred_language: opts.lang ?? "en", active: true });
  if (p.error) throw p.error;
  const a = await sb.from("auth_pins").insert({ profile_id: id, pin_hash: bcrypt.hashSync(pin, 4), failed_attempts: 0 });
  if (a.error) throw a.error;
  return { id, phone, digits, pin, name };
}

/** Minimal cookie-jar fetch for API tests. */
export function apiSession() {
  const jar = new Map<string, string>();
  const call = async (path: string, init: RequestInit = {}) => {
    const res = await fetch(BASE + path, {
      ...init,
      redirect: "manual",
      headers: {
        // multipart bodies set their own content-type (with the boundary)
        ...(init.body instanceof FormData ? {} : { "content-type": "application/json" }),
        cookie: [...jar].map(([k, v]) => `${k}=${v}`).join("; "),
        ...(init.headers ?? {}),
      },
    });
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(";");
      const i = kv.indexOf("=");
      jar.set(kv.slice(0, i), kv.slice(i + 1));
    }
    return res;
  };
  return {
    call,
    login: (phone: string, pin: string) => call("/api/auth/pin-login", { method: "POST", body: JSON.stringify({ phone, pin }) }),
  };
}

export async function newPhone(browser: Browser): Promise<{ ctx: BrowserContext; page: Page; errors: string[] }> {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: "America/Los_Angeles", locale: "en-US" });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page, errors };
}

export async function uiLogin(page: Page, digits: string, pin: string) {
  await page.goto(BASE + "/login", { waitUntil: "networkidle" });
  for (const d of digits) await page.getByRole("button", { name: d, exact: true }).click();
  await page.getByRole("button", { name: /^(Next|Siguiente)$/ }).click();
  for (const d of pin) await page.getByRole("button", { name: d, exact: true }).click();
}

/** A different squiggle every time (the database refuses the same signature image twice). */
export async function drawSignature(page: Page) {
  const box = (await page.getByTestId("signature-pad").boundingBox())!;
  const x0 = 20 + crypto.randomInt(30), y0 = 90 + crypto.randomInt(40), amp = 20 + crypto.randomInt(30), f = 1.5 + Math.random() * 2;
  await page.mouse.move(box.x + x0, box.y + y0);
  await page.mouse.down();
  for (let i = 0; i < 20; i++) await page.mouse.move(box.x + x0 + i * 14, box.y + y0 + Math.sin(i / f) * amp, { steps: 2 });
  await page.mouse.up();
}

export const JOBSITE_1 = "10000000-0000-4000-8000-000000000001";

/** Fresh foreman + crew + workers (isolated from demo data). */
export async function makeCrew(workers = 3, lang: "en" | "es" = "en") {
  const foreman = await makeEmployee({ role: "foreman", crew: null, lang });
  const sb = admin();
  const crewId = crypto.randomUUID();
  const c = await sb.from("crews").insert({ id: crewId, name: `E2E Crew ${foreman.digits.slice(-4)}`, foreman_id: foreman.id, default_jobsite_id: JOBSITE_1, active: true });
  if (c.error) throw c.error;
  const people = [];
  for (let i = 0; i < workers; i++) people.push(await makeEmployee({ crew: crewId }));
  return { foreman, crewId, people };
}
