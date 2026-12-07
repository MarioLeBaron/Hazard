import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { admin, chromium, drawSignature, makeEmployee, newPhone, uiLogin } from "./helpers";

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

async function passQuiz(page: import("playwright").Page) {
  // First try: always option 0. If not 3/3, read the green answers and retry (tests the retry path too).
  for (let i = 0; i < 3; i++) await page.getByTestId("option-0").click();
  if (!(await page.getByTestId("quiz-passed").count())) {
    const rights = await page.$$eval("ol li", (lis) => lis.map((li) => [...li.querySelectorAll("p")].slice(1).findIndex((x) => x.textContent!.startsWith("✓"))));
    await page.getByTestId("try-again").click();
    for (const r of rights) await page.getByTestId(`option-${r}`).click();
  }
  await page.getByTestId("quiz-passed").waitFor();
}

describe("employee phone flow", () => {
  it("login → read → key points → quiz → sign → uploaded", async () => {
    const e = await makeEmployee({ lang: "en" });
    const { ctx, page, errors } = await newPhone(browser);
    await uiLogin(page, e.digits, e.pin);
    await page.waitForURL("**/home");
    await page.getByTestId("start-talk").click();
    await page.getByTestId("script").waitFor();
    await page.getByTestId("next-points").click();
    await page.getByTestId("next-quiz").click();
    await passQuiz(page);
    await page.getByTestId("go-sign").click();
    expect(await page.getByTestId("sign").isDisabled()).toBe(true); // no ink yet
    await drawSignature(page);
    await page.getByTestId("sign").click();
    await page.getByTestId("done").waitFor();
    expect(await page.getByTestId("done-status").textContent()).toContain("Uploaded");
    await page.getByRole("button", { name: "Back to home" }).click();
    await page.getByTestId("signed-banner").waitFor();
    const { count } = await admin().from("signatures").select("id", { count: "exact", head: true }).eq("employee_id", e.id);
    expect(count).toBe(1);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it("offline: app opens with no signal, signature waits on the phone, uploads when signal returns", async () => {
    const e = await makeEmployee({ lang: "es" });
    const { ctx, page, errors } = await newPhone(browser);
    await uiLogin(page, e.digits, e.pin);
    await page.waitForURL("**/home");
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload(); // goes through the service worker → cached for offline
    await page.getByTestId("week-card").waitFor();

    await ctx.setOffline(true);
    await page.reload();
    await page.getByTestId("week-card").waitFor();
    expect(await page.getByTestId("sync-badge").textContent()).toContain("Sin señal");
    await page.getByTestId("start-talk").click();
    await page.getByTestId("next-points").click();
    await page.getByTestId("next-quiz").click();
    await passQuiz(page);
    await page.getByTestId("go-sign").click();
    await drawSignature(page);
    await page.getByTestId("sign").click();
    await page.getByTestId("done").waitFor();
    expect(await page.getByTestId("done-status").textContent()).toContain("Guardado en este teléfono");
    expect(await page.getByTestId("sync-badge").textContent()).toContain("1 esperando subir");
    let { count } = await admin().from("signatures").select("id", { count: "exact", head: true }).eq("employee_id", e.id);
    expect(count).toBe(0); // really still on the phone

    await ctx.setOffline(false);
    await page.getByTestId("sync-badge").filter({ hasText: "Todo subido" }).waitFor({ timeout: 20_000 });
    ({ count } = await admin().from("signatures").select("id", { count: "exact", head: true }).eq("employee_id", e.id));
    expect(count).toBe(1);
    expect(errors).toEqual([]);
    await ctx.close();
  });

  it("signed-out visitor is sent to the login screen", async () => {
    const { ctx, page } = await newPhone(browser);
    await page.goto((process.env.E2E_BASE_URL ?? "http://localhost:3124") + "/home");
    await page.waitForURL("**/login");
    await ctx.close();
  });
});
