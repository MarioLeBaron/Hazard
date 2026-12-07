import { describe, it, expect } from "vitest";
import crypto from "node:crypto";
import { multipartBody, readServiceAccount, serviceJwt, uploadToDrive } from "@/lib/reports/drive";

const { privateKey, publicKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const sa = { client_email: "b12@test.iam.gserviceaccount.com", private_key: privateKey.export({ type: "pkcs8", format: "pem" }).toString() };

describe("Drive upload (no network)", () => {
  it("reads the key JSON; bad JSON = not configured", () => {
    expect(readServiceAccount(JSON.stringify(sa))?.client_email).toBe(sa.client_email);
    expect(readServiceAccount("{nope")).toBeNull();
    expect(readServiceAccount(undefined)).toBeNull();
  });
  it("JWT is RS256-signed with drive.file scope and 1h expiry", () => {
    const [h, b, s] = serviceJwt(sa, 1_800_000_000).split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "RS256", typ: "JWT" });
    const body = JSON.parse(Buffer.from(b, "base64url").toString());
    expect(body).toMatchObject({ iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive.file", exp: 1_800_003_600 });
    expect(crypto.createVerify("RSA-SHA256").update(`${h}.${b}`).verify(publicKey, Buffer.from(s, "base64url"))).toBe(true);
  });
  it("multipart body has metadata then the exact bytes", () => {
    const body = multipartBody({ name: "a.csv" }, "text/csv", new Uint8Array([1, 2, 3]), "XX");
    const txt = body.toString("latin1");
    expect(txt.startsWith("--XX\r\nContent-Type: application/json")).toBe(true);
    expect(txt).toContain('{"name":"a.csv"}');
    expect(txt).toContain("Content-Type: text/csv\r\n\r\n\x01\x02\x03\r\n--XX--");
  });
  it("token → upload into the folder (shared drives allowed)", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      if (url.includes("oauth2")) return new Response(JSON.stringify({ access_token: "tok" }), { status: 200 });
      return new Response(JSON.stringify({ id: "file1", webViewLink: "https://drive/x" }), { status: 200 });
    }) as unknown as typeof fetch;
    const r = await uploadToDrive({ name: "w.csv", mime: "text/csv", bytes: new Uint8Array([65]), folderId: "F1" }, sa, fake);
    expect(r.id).toBe("file1");
    expect(calls[1].url).toContain("supportsAllDrives=true");
    expect((calls[1].init.headers as Record<string, string>).authorization).toBe("Bearer tok");
    expect(Buffer.from(calls[1].init.body as Uint8Array).toString()).toContain('"parents":["F1"]');
  });
  it("Google's error message comes through", async () => {
    const fake = (async (url: string) => url.includes("oauth2")
      ? new Response(JSON.stringify({ access_token: "tok" }))
      : new Response(JSON.stringify({ error: { message: "Service Accounts do not have storage quota." } }), { status: 403 })) as unknown as typeof fetch;
    await expect(uploadToDrive({ name: "w", mime: "text/csv", bytes: new Uint8Array(), folderId: "F" }, sa, fake)).rejects.toThrow(/storage quota/);
  });
});
