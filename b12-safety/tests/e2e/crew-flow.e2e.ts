import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser, Page } from "playwright";
import { admin, chromium, drawSignature, makeCrew, newPhone, uiLogin } from "./helpers";

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

async function newTablet() {
  const ctx = await browser.newContext({ viewport: { width: 820, height: 1180 }, timezoneId: "America/Los_Angeles", locale: "en-US" });
  const page = await ctx.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  return { ctx, page, errors };
}

async function signFor(page: Page, testId: string) {
  await page.getByTestId(testId).click();
  await page.getByTestId("signer-name").waitFor();
  expect(await page.getByTestId("crew-sign").isDisabled()).toBe(true);
  await drawSignature(page);
  await page.getByTestId("crew-sign").click();
  await page.getByTestId("signed-count").waitFor();
}

describe("crew sign mode (foreman tablet)", () => {
  it("runs a meeting: 2 of 3 workers + 1 guest sign; meeting + signatures stored; absent shown", async () => {
    const crew = await makeCrew(3);
    const { ctx, page, errors } = await newTablet();
    await uiLogin(page, crew.foreman.digits, crew.foreman.pin);
    await page.waitForURL("**/crew");
    await page.getByTestId("new-meeting").click();
    await page.getByTestId("begin").click();
    await page.getByTestId("present-script").waitFor();
    await page.getByTestId("hazard-notes").fill("Cords across the hallway by unit 4");
    await page.getByTestId("to-roster").click();

    await signFor(page, `roster-${crew.people[0].id}`);
    await signFor(page, `roster-${crew.people[1].id}`);
    await page.getByTestId("add-guest").click();
    await page.getByTestId("guest-name").fill("Pedro Sánchez");
    await page.getByTestId("guest-next").click();
    await drawSignature(page);
    await page.getByTestId("crew-sign").click();
    expect(await page.getByTestId("signed-count").textContent()).toContain("3 / 4");
    expect(await page.getByTestId(`roster-${crew.people[0].id}`).isDisabled()).toBe(true); // can't sign twice

    await page.getByTestId("finish").click();
    await page.getByTestId("summary").waitFor();
    expect(await page.getByTestId("summary-status").textContent()).toContain("Uploaded");
    expect(await page.getByTestId("summary").textContent()).toContain(crew.people[2].name); // absent

    const sb = admin();
    const { data: meetings } = await sb.from("meetings").select("id, foreman_id, jobsite_id, discussion_notes").eq("crew_id", crew.crewId);
    expect(meetings).toHaveLength(1);
    expect(meetings![0]).toMatchObject({ foreman_id: crew.foreman.id, discussion_notes: "Cords across the hallway by unit 4" });
    const { data: sigs } = await sb.from("signatures").select("employee_id, guest_name, is_guest, identity_method, quiz_answers, submitted_by").eq("meeting_id", meetings![0].id);
    expect(sigs).toHaveLength(3);
    expect(sigs!.filter((s) => s.is_guest)).toEqual([expect.objectContaining({ guest_name: "Pedro Sánchez", identity_method: "guest" })]);
    expect(sigs!.every((s) => s.quiz_answers === null && s.submitted_by === crew.foreman.id)).toBe(true);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it("works fully offline, survives a reload mid-meeting, then syncs", async () => {
    const crew = await makeCrew(2);
    const { ctx, page, errors } = await newTablet();
    await uiLogin(page, crew.foreman.digits, crew.foreman.pin);
    await page.waitForURL("**/crew");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.getByTestId("new-meeting").waitFor();

    await ctx.setOffline(true);
    await page.reload();
    await page.getByTestId("new-meeting").click();
    await page.getByTestId("begin").click();
    await page.getByTestId("to-roster").click();
    await signFor(page, `roster-${crew.people[0].id}`);

    await page.reload(); // tablet refreshed / app closed mid-meeting
    await page.getByTestId("draft-card").waitFor();
    await page.getByTestId("resume").click();
    expect(await page.getByTestId("signed-count").textContent()).toContain("1 / 2");
    await signFor(page, `roster-${crew.people[1].id}`);
    await page.getByTestId("finish").click();
    await page.getByTestId("summary").waitFor();
    expect(await page.getByTestId("summary-status").textContent()).toContain("Saved on this phone");
    expect(await page.getByTestId("sync-badge").textContent()).toContain("3 waiting");

    const sb = admin();
    let { count } = await sb.from("meetings").select("id", { count: "exact", head: true }).eq("crew_id", crew.crewId);
    expect(count).toBe(0);
    await ctx.setOffline(false);
    await page.getByTestId("sync-badge").filter({ hasText: "All uploaded" }).waitFor({ timeout: 20_000 });
    ({ count } = await sb.from("meetings").select("id", { count: "exact", head: true }).eq("crew_id", crew.crewId));
    expect(count).toBe(1);
    const { count: sigCount } = await sb.from("signatures").select("id", { count: "exact", head: true }).eq("crew_id", crew.crewId);
    expect(sigCount).toBe(2);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it("employees can't open crew mode", async () => {
    const crew = await makeCrew(1);
    const { ctx, page } = await newPhone(browser);
    await uiLogin(page, crew.people[0].digits, crew.people[0].pin);
    await page.waitForURL("**/home");
    await page.goto((process.env.E2E_BASE_URL ?? "http://localhost:3124") + "/crew");
    await page.waitForURL("**/home");
    await ctx.close();
  });
});
