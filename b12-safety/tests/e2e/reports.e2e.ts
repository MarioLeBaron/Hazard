import crypto from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Browser } from "playwright";
import { PDFDocument } from "pdf-lib";
import { admin, apiSession, BASE, chromium, JOBSITE_1, makeCrew, makeEmployee, newPhone, uiLogin } from "./helpers";
import { fakeSignaturePng } from "@/lib/seed/png";
import { localDate, weekStart } from "@/lib/workdays";

let browser: Browser;
beforeAll(async () => { browser = await chromium.launch(); });
afterAll(async () => { await browser?.close(); });

/** A crew meeting with one signed worker + one guest, written straight to the DB (service role). */
async function seedMeeting() {
  const crew = await makeCrew(2);
  const sb = admin();
  const { data: tv } = await sb.from("talks").select("current_version_id").eq("number", 6).single();
  const id = crypto.randomUUID();
  const now = Date.now();
  const m = await sb.from("meetings").insert({
    id, talk_version_id: tv!.current_version_id, crew_id: crew.crewId, jobsite_id: JOBSITE_1, foreman_id: crew.foreman.id, language: "es",
    started_at: new Date(now - 900_000).toISOString(), ended_at: new Date(now - 60_000).toISOString(), discussion_notes: "E2E open shaft on level 2",
  });
  if (m.error) throw m.error;
  for (const [i, who] of [[1, { employee_id: crew.people[0].id }], [2, { guest_name: "E2E Guest, ABC Electric" }]] as const) {
    const png = fakeSignaturePng(i + 40);
    const sid = crypto.randomUUID();
    const path = `e2e/${sid}.png`;
    const up = await sb.storage.from("signatures").upload(path, png, { contentType: "image/png" });
    if (up.error) throw up.error;
    const s = await sb.from("signatures").insert({
      id: sid, mode: "crew", meeting_id: id, talk_version_id: tv!.current_version_id, language: "es", signature_path: path,
      signature_sha256: crypto.createHash("sha256").update(png).digest("hex"), signed_at: new Date(now - 600_000 + i * 1000).toISOString(),
      identity_method: "guest_name" in who ? "guest" : "crew_name_tap", ...who,
    });
    if (s.error) throw s.error;
  }
  return { crew, meetingId: id, week: weekStart(localDate(new Date(now - 900_000))) };
}

async function session(p: { phone: string; pin: string }) {
  const s = apiSession();
  expect((await s.login(p.phone, p.pin)).status).toBe(200);
  return s;
}

describe("meeting PDF", () => {
  it("admin + that crew's foreman get the sheet; other foreman 404; worker 403; signed out 401", async () => {
    const { crew, meetingId } = await seedMeeting();
    const boss = await makeEmployee({ role: "admin" });
    const other = await makeEmployee({ role: "foreman" });
    const url = `/api/reports/meeting/${meetingId}`;

    const r = await (await session(boss)).call(url);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toBe("application/pdf");
    const doc = await PDFDocument.load(new Uint8Array(await r.arrayBuffer()));
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getTitle()).toMatch(/Toolbox Talk #6/);

    expect((await (await session(crew.foreman)).call(url)).status).toBe(200);
    expect((await (await session(other)).call(url)).status).toBe(404);
    expect((await (await session(crew.people[1])).call(url)).status).toBe(403);
    expect((await apiSession().call(url)).status).toBe(401);
    const { count } = await admin().from("export_log").select("id", { count: "exact", head: true }).eq("kind", "meeting_pdf").contains("params", { meeting_id: meetingId });
    expect(count).toBe(2);
  });
});

describe("weekly CSV / PDF / Drive", () => {
  it("admin CSV has the meeting rows (guest flagged, CSV-safe); workers/foremen blocked", async () => {
    const { crew, week, meetingId } = await seedMeeting();
    const boss = await session(await makeEmployee({ role: "admin" }));
    const r = await boss.call(`/api/reports/week?w=${week}&format=csv`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-disposition")).toContain(`B12-toolbox-talks-week-${week}.csv`);
    const rows = (await r.text()).split("\r\n").filter((l) => l.includes(meetingId));
    expect(rows).toHaveLength(2);
    expect(rows.find((l) => l.includes(crew.people[0].name))).toContain(",no,es,");
    expect(rows.find((l) => l.includes("E2E Guest"))).toContain('"E2E Guest, ABC Electric"');

    const pdf = await boss.call(`/api/reports/week?w=${week}&format=pdf`);
    expect(pdf.status).toBe(200);
    expect((await PDFDocument.load(new Uint8Array(await pdf.arrayBuffer()))).getPageCount()).toBeGreaterThanOrEqual(2);

    expect((await (await session(crew.foreman)).call(`/api/reports/week?w=${week}&format=csv`)).status).toBe(403);
    expect((await (await session(crew.people[0])).call(`/api/reports/week?w=${week}&format=csv`)).status).toBe(403);
  });

  it("Save to Drive: files kept in the private reports bucket; Drive skipped (not set up) and says why", async () => {
    const { week } = await seedMeeting();
    const boss = await session(await makeEmployee({ role: "admin" }));
    const r = await boss.call("/api/reports/week/drive", { method: "POST", body: JSON.stringify({ week }) });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.drive.status).toBe("skipped");
    expect(j.stored).toHaveLength(2);
    expect(j.counts.missingImages).toBe(0);
    const dl = await admin().storage.from("reports").download(j.stored[0]);
    expect(dl.error).toBeNull();
    // reports bucket is admin-only: a worker's session can't list it
    const worker = await makeEmployee();
    const ws = await session(worker);
    expect((await ws.call("/api/reports/week/drive", { method: "POST", body: JSON.stringify({ week }) })).status).toBe(403);
  });
});

describe("weekly scheduled job", () => {
  it("refuses without the secret; with it, saves last week's files", async () => {
    expect((await fetch(`${BASE}/api/cron/weekly`)).status).toBe(401);
    expect((await fetch(`${BASE}/api/cron/weekly`, { headers: { authorization: "Bearer wrong-wrong-wrong-wrong" } })).status).toBe(401);
    const secret = process.env.CRON_SECRET!;
    expect(secret).toBeTruthy();
    const r = await fetch(`${BASE}/api/cron/weekly`, { headers: { authorization: `Bearer ${secret}` } });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.stored).toHaveLength(2);
    // this week now has a talk for everyone (rotation fills it if nobody chose one)
    const { count } = await admin().from("talk_assignments").select("id", { count: "exact", head: true }).eq("week_start", j.week).is("crew_id", null);
    expect(count).toBeGreaterThanOrEqual(1);
    // ...but it is not sent: only the Safety Manager sends
    if (j.proposed) {
      const { data } = await admin().from("weekly_releases").select("id").eq("week_start", j.week).maybeSingle();
      expect(data).toBeNull();
    }
  });
});

describe("hazard report (stub)", () => {
  it("worker sends note + photo from the phone; admin sees it with the photo and closes it", async () => {
    const w = await makeEmployee({ crew: (await makeCrew(0)).crewId });
    const { ctx, page, errors } = await newPhone(browser);
    await uiLogin(page, w.digits, w.pin);
    await page.getByTestId("report-hazard").click();
    await page.getByTestId("hazard-send").click();
    expect(await page.getByTestId("hazard-error").innerText()).toMatch(/few words/);
    const note = `E2E missing guardrail at stair 2 ${crypto.randomInt(1e6)}`;
    await page.getByTestId("hazard-note").fill(note);
    await page.getByTestId("hazard-photo").setInputFiles({ name: "h.png", mimeType: "image/png", buffer: Buffer.from(fakeSignaturePng(77)) });
    await page.getByTestId("hazard-send").click();
    await page.getByTestId("hazard-sent").waitFor();
    expect(errors).toEqual([]);
    await ctx.close();

    const { data: h } = await admin().from("hazard_reports").select("id, status, photo_path, jobsite_id, reporter_id").eq("note", note).single();
    expect(h).toMatchObject({ status: "new", reporter_id: w.id, jobsite_id: JOBSITE_1 });
    expect(h!.photo_path!.startsWith(`${w.id}/`)).toBe(true);

    const boss = await makeEmployee({ role: "admin" });
    const a = await browser.newContext({ viewport: { width: 1000, height: 900 } });
    const ap = await a.newPage();
    await uiLogin(ap, boss.digits, boss.pin);
    await ap.waitForURL(/\/admin$/);
    await ap.goto(BASE + "/admin/hazards", { waitUntil: "networkidle" });
    const card = ap.getByTestId(`hazard-${h!.id}`);
    expect(await card.locator("img").count()).toBe(1);
    await card.getByTestId("hazard-close").click();
    await card.waitFor({ state: "detached" });
    const { data: after } = await admin().from("hazard_reports").select("status").eq("id", h!.id).single();
    expect(after!.status).toBe("closed");
    await a.close();
  });

  it("API refuses: signed out, empty note, non-image file", async () => {
    const fd = () => { const f = new FormData(); f.set("note", "E2E something"); return f; };
    expect((await fetch(`${BASE}/api/hazards`, { method: "POST", body: fd() })).status).toBe(401);
    const w = await makeEmployee();
    const s = await session(w);
    const send = (f: FormData) => s.call("/api/hazards", { method: "POST", body: f });
    const empty = new FormData(); empty.set("note", " ");
    expect((await send(empty)).status).toBe(400);
    const bad = fd(); bad.set("photo", new Blob(["#!/bin/sh"], { type: "text/x-shellscript" }), "x.sh");
    expect((await send(bad)).status).toBe(415);
    // a good one goes through (proves the 400/415 above were for the right reason)
    expect((await send(fd())).status).toBe(200);
  });
});

describe("/setup: first Safety Manager (no demo data needed)", () => {
  it("creates an admin with a one-time PIN that logs in to /admin; wrong token refused", async () => {
    const digits = `555${crypto.randomInt(1_000_000, 9_999_999)}`;
    const body = JSON.stringify({ step: "admin", name: "E2E First Admin", phone: digits });
    const bad = await fetch(`${BASE}/api/setup`, { method: "POST", headers: { "content-type": "application/json", "x-setup-token": "wrong-token-123" }, body });
    expect(bad.status).toBe(401);
    const r = await fetch(`${BASE}/api/setup`, { method: "POST", headers: { "content-type": "application/json", "x-setup-token": process.env.SETUP_TOKEN! }, body });
    const j = await r.json();
    expect(j.ok).toBe(true);
    expect(j.result.pin).toMatch(/^\d{4}$/);
    const s = apiSession();
    const login = await s.login(digits, j.result.pin);
    expect((await login.json()).home).toBe("/admin");
    expect((await s.call("/admin")).status).toBe(200);
  });
});
