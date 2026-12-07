import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, Page } from "playwright";
import { createClient } from "@supabase/supabase-js";
import { admin, apiSession, BASE, chromium, JOBSITE_1, makeCrew, makeEmployee, uiLogin } from "./helpers";
import { phoneToAuthEmail } from "@/lib/auth/phone";

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

async function adminPage() {
  const boss = await makeEmployee({ role: "admin" });
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 900 }, timezoneId: "America/Los_Angeles", locale: "en-US" });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await uiLogin(page, boss.digits, boss.pin);
  await page.waitForURL(/\/admin$/);
  return { boss, ctx, page, errors };
}

const loginStatus = async (phone: string, pin: string) => (await apiSession().login(phone, pin)).status;

async function formResult(page: Page, form: string) {
  const f = page.getByTestId(form);
  await f.locator("[data-testid=form-ok], [data-testid=form-error], [data-testid=new-pin-box]").first().waitFor();
  return f;
}

describe("admin access", () => {
  it("workers and foremen can't open /admin; signed-out goes to login", async () => {
    const worker = await makeEmployee();
    const foreman = await makeEmployee({ role: "foreman" });
    for (const [who, home] of [[worker, "/home"], [foreman, "/crew"]] as const) {
      const s = apiSession();
      await s.login(who.phone, who.pin);
      for (const path of ["/admin", "/admin/people", "/admin/week"]) {
        const r = await s.call(path);
        expect(r.status).toBe(307);
        expect(new URL(r.headers.get("location")!, BASE).pathname).toBe(home);
      }
    }
    const anon = await apiSession().call("/admin");
    expect(new URL(anon.headers.get("location")!, BASE).pathname).toBe("/login");
  });
});

describe("manage people", () => {
  it("add person → one-time PIN works; reset PIN → old fails, new works; deactivate → can't log in", async () => {
    const { page, errors, ctx } = await adminPage();
    await page.goto(BASE + "/admin/people", { waitUntil: "networkidle" });
    const digits = `555${crypto.randomInt(1_000_000, 9_999_999)}`;
    // Someone pre-registers this phone's login with a password they know (security review #2)
    const known = "attacker-knows-this-1";
    const pre = await admin().auth.admin.createUser({ email: phoneToAuthEmail(`+1${digits}`), password: known, email_confirm: true });
    expect(pre.error).toBeNull();
    await page.getByTestId("add-person").click();
    const f = page.getByTestId("add-person-form");
    await f.locator("[name=full_name]").fill(`E2E Added ${digits.slice(-4)}`);
    await f.locator("[name=phone]").fill(digits);
    await f.locator("[name=lang]").selectOption("es");
    await page.getByTestId("add-person-submit").click();
    const pin1 = (await (await formResult(page, "add-person-form")).getByTestId("new-pin").innerText()).trim();
    expect(pin1).toMatch(/^\d{4}$/);
    const phone = `+1${digits}`;
    expect(await loginStatus(phone, pin1)).toBe(200);

    const { data: prof } = await admin().from("profiles").select("id, role, preferred_language, active").eq("phone", phone).single();
    expect(prof).toMatchObject({ role: "employee", preferred_language: "es", active: true });
    // ...the pre-registered login was replaced, so that password is useless
    expect(prof!.id).not.toBe(pre.data.user!.id);
    const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
    expect((await anon.auth.signInWithPassword({ email: phoneToAuthEmail(phone), password: known })).error).not.toBeNull();

    // duplicate phone is refused (form stays open after adding)
    await f.locator("[name=full_name]").fill("E2E Dup");
    await f.locator("[name=phone]").fill(digits);
    await page.getByTestId("add-person-submit").click();
    expect(await (await formResult(page, "add-person-form")).getByTestId("form-error").innerText()).toMatch(/already/);

    await page.reload({ waitUntil: "networkidle" });
    const row = page.getByTestId(`person-${phone}`);
    await row.getByTestId("reset-pin").click();
    await row.getByTestId("new-pin").waitFor();
    const pin2 = (await row.getByTestId("new-pin").innerText()).trim();
    if (pin2 !== pin1) expect(await loginStatus(phone, pin1)).toBe(401);
    expect(await loginStatus(phone, pin2)).toBe(200);

    await row.getByTestId("deactivate").click();
    await page.getByTestId(`person-${phone}`).waitFor({ state: "detached" });
    expect(await loginStatus(phone, pin2)).toBe(401);
    // the login itself is blocked too (no token refresh for a session that was already open)
    const { data: au } = await admin().auth.admin.getUserById(prof!.id);
    expect(Date.parse(au.user!.banned_until!)).toBeGreaterThan(Date.now() + 365 * 86_400_000);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it("reset PIN clears a lockout", async () => {
    const w = await makeEmployee();
    for (let i = 0; i < 5; i++) await loginStatus(w.phone, w.pin === "1000" ? "1001" : "1000");
    expect(await loginStatus(w.phone, w.pin)).toBe(423);
    const { page, ctx } = await adminPage();
    await page.goto(BASE + "/admin/people", { waitUntil: "networkidle" });
    const row = page.getByTestId(`person-${w.phone}`);
    await row.getByTestId("reset-pin").click();
    await row.getByTestId("new-pin").waitFor();
    expect(await loginStatus(w.phone, (await row.getByTestId("new-pin").innerText()).trim())).toBe(200);
    await ctx.close();
  });
});

describe("weekly talk", () => {
  it("use rotation, override one crew with a reason, send; WhatsApp text has both languages; can't send twice", async () => {
    const crew = await makeCrew(1);
    const { page, boss, errors, ctx } = await adminPage();
    // far-future Monday nobody else uses
    const d = new Date(Date.UTC(2031, 0, 6 + 7 * crypto.randomInt(0, 2000)));
    const week = d.toISOString().slice(0, 10);
    await page.goto(`${BASE}/admin/week?w=${week}`, { waitUntil: "networkidle" });
    const proposal = (await page.getByTestId("proposal").innerText()).trim();
    await page.getByTestId("use-proposal").click();
    await page.getByTestId("company-talk").filter({ hasText: proposal }).waitFor();

    const row = page.getByTestId(`crew-week-${crew.crewId}`);
    await row.locator("summary").click();
    const f = page.getByTestId(`crew-override-${crew.crewId}`);
    await f.locator("select").selectOption({ index: 6 }); // talk #07
    await f.locator("[name=reason]").fill("E2E stilts week");
    await f.getByRole("button").click();
    await row.getByTestId("crew-talk").filter({ hasText: "E2E stilts week" }).waitFor();
    expect(await row.getByTestId("crew-talk").innerText()).toContain("#07");

    // the DB agrees (same rule the employee app uses)
    const sb = admin();
    const { data: eff } = await sb.rpc("effective_talk", { p_week: week, p_crew: crew.crewId });
    const { data: t7 } = await sb.from("talks").select("id").eq("number", 7).single();
    expect(eff).toBe(t7!.id);

    await page.getByTestId("send-form").locator("[name=note_en]").fill("Bring rain gear");
    await page.getByTestId("send-form").locator("[name=note_es]").fill("Traigan ropa de lluvia");
    await page.getByTestId("send-week").click();
    await page.getByTestId("sent-status").waitFor();
    const txt = await page.getByTestId("whatsapp-text").inputValue();
    expect(txt).toContain(proposal.replace(/^#\d+ /, ""));
    expect(txt).toContain("Bring rain gear");
    expect(txt).toContain("Traigan ropa de lluvia");
    expect(txt).toMatch(/E2E Crew \d{4}: #07/);

    const { data: rel } = await sb.from("weekly_releases").select("sent_by").eq("week_start", week).single();
    expect(rel!.sent_by).toBe(boss.id);
    // a second release for the same week is impossible at the DB level
    const dup = await sb.from("weekly_releases").insert({ week_start: week, sent_by: boss.id });
    expect(dup.error?.code).toBe("23505");
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it("changing the talk for everyone needs a reason (server checks too)", async () => {
    const { page, ctx } = await adminPage();
    const week = new Date(Date.UTC(2031, 0, 6 + 7 * crypto.randomInt(2000, 4000))).toISOString().slice(0, 10);
    await page.goto(`${BASE}/admin/week?w=${week}`, { waitUntil: "networkidle" });
    await page.getByTestId("change-company").click();
    const f = page.getByTestId("company-form");
    await f.locator("select").selectOption({ index: 20 });
    await f.getByRole("button").click();
    expect(await (await formResult(page, "company-form")).getByTestId("form-error").innerText()).toMatch(/reason/i);
    const { count } = await admin().from("talk_assignments").select("id", { count: "exact", head: true }).eq("week_start", week);
    expect(count).toBe(0);
    await ctx.close();
  });
});

describe("dashboard", () => {
  it("new crew is red; after a foreman meeting it turns green; holiday + rain-out appear in the calendar", async () => {
    const crew = await makeCrew(1);
    const { page, errors, ctx } = await adminPage();
    await page.goto(BASE + "/admin", { waitUntil: "networkidle" });
    const card = page.getByTestId(`crew-card-${crew.crewId}`);
    expect(await card.getAttribute("data-status")).toBe("red");
    expect(await page.getByTestId("overdue-list").innerText()).toContain(crew.people[0].name);

    const sb = admin();
    const { data: tv } = await sb.from("talks").select("current_version_id").eq("number", 1).single();
    const now = new Date();
    const m = await sb.from("meetings").insert({
      id: crypto.randomUUID(), talk_version_id: tv!.current_version_id, crew_id: crew.crewId, jobsite_id: JOBSITE_1,
      foreman_id: crew.foreman.id, language: "en", started_at: new Date(now.getTime() - 600_000).toISOString(), ended_at: now.toISOString(),
    });
    expect(m.error).toBeNull();
    await page.reload({ waitUntil: "networkidle" });
    expect(await card.getAttribute("data-status")).toBe("green");
    expect(await card.getByTestId("days-since").innerText()).toBe("0");
    // the worker didn't sign, so they are still on the overdue list; the foreman (led it) is not
    const overdue = await page.getByTestId("overdue-list").innerText();
    expect(overdue).toContain(crew.people[0].name);
    expect(overdue).not.toContain(crew.foreman.name);

    await page.goto(BASE + "/admin/calendar", { waitUntil: "networkidle" });
    const day = `20${30 + crypto.randomInt(0, 9)}-0${crypto.randomInt(1, 9)}-1${crypto.randomInt(0, 9)}`;
    const hf = page.getByTestId("add-holiday-form");
    await hf.locator("[name=date]").fill(day);
    await hf.locator("[name=name_en]").fill("E2E Holiday");
    await hf.getByRole("button").click();
    await (await formResult(page, "add-holiday-form")).getByTestId("form-ok").waitFor();
    const cf = page.getByTestId("add-crewday-form");
    await cf.locator("[name=crew_id]").selectOption(crew.crewId);
    await cf.locator("[name=date]").fill(day);
    await cf.locator("[name=note]").fill("E2E rain-out");
    await cf.getByRole("button").click();
    await (await formResult(page, "add-crewday-form")).getByTestId("form-ok").waitFor();
    const { data: cd } = await sb.from("crew_days").select("worked").eq("crew_id", crew.crewId).eq("date", day).single();
    expect(cd!.worked).toBe(false);
    await sb.from("holidays").delete().eq("date", day);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it("settings refuse an overdue limit above 10 working days", async () => {
    const { page, ctx } = await adminPage();
    await page.goto(BASE + "/admin/settings", { waitUntil: "networkidle" });
    const f = page.getByTestId("settings-form");
    await f.locator("[name=overdue_red_days]").evaluate((el: HTMLInputElement) => { el.removeAttribute("max"); el.value = "12"; });
    await f.getByRole("button").click();
    expect(await (await formResult(page, "settings-form")).getByTestId("form-error").innerText()).toMatch(/1–10/);
    const { data } = await admin().from("company_settings").select("overdue_red_days").eq("id", 1).single();
    expect(data!.overdue_red_days).toBe(10);
    await ctx.close();
  });
});
