import crypto from "node:crypto";

/**
 * Google Drive upload with a service account (no extra npm packages).
 * Env: GOOGLE_SERVICE_ACCOUNT_JSON = the key file's JSON. Folder: company_settings.drive_folder_id.
 * REVIEW: service accounts have no storage of their own. The folder must be in a **Shared drive**
 * (Google Workspace) with the service account added as Content manager; a folder in someone's
 * My Drive fails with "Service Accounts do not have storage quota".
 */
export type ServiceAccount = { client_email: string; private_key: string; token_uri?: string };
type Fetch = typeof fetch;

export function readServiceAccount(raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON): ServiceAccount | null {
  if (!raw) return null;
  try {
    const sa = JSON.parse(raw) as ServiceAccount;
    return sa.client_email && sa.private_key ? sa : null;
  } catch {
    return null;
  }
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");

/** Signed JWT for the OAuth "jwt-bearer" grant (RS256). */
export function serviceJwt(sa: ServiceAccount, now = Math.floor(Date.now() / 1000)): string {
  const head = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const body = b64url(JSON.stringify({
    iss: sa.client_email, scope: "https://www.googleapis.com/auth/drive.file",
    aud: sa.token_uri ?? "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600,
  }));
  const sig = crypto.createSign("RSA-SHA256").update(`${head}.${body}`).sign(sa.private_key);
  return `${head}.${body}.${b64url(sig)}`;
}

export async function accessToken(sa: ServiceAccount, fetchImpl: Fetch = fetch): Promise<string> {
  const r = await fetchImpl(sa.token_uri ?? "https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer", assertion: serviceJwt(sa) }),
  });
  const j = (await r.json().catch(() => ({}))) as { access_token?: string; error_description?: string; error?: string };
  if (!r.ok || !j.access_token) throw new Error(`Google sign-in failed: ${j.error_description ?? j.error ?? r.status}`);
  return j.access_token;
}

/** multipart/related body: JSON metadata + file bytes. */
export function multipartBody(meta: object, mime: string, bytes: Uint8Array, boundary: string): Buffer {
  return Buffer.concat([
    Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`),
    Buffer.from(bytes),
    Buffer.from(`\r\n--${boundary}--\r\n`),
  ]);
}

export async function uploadToDrive(
  file: { name: string; mime: string; bytes: Uint8Array; folderId: string },
  sa: ServiceAccount,
  fetchImpl: Fetch = fetch,
): Promise<{ id: string; webViewLink?: string }> {
  const token = await accessToken(sa, fetchImpl);
  const boundary = `b12-${crypto.randomBytes(12).toString("hex")}`;
  const r = await fetchImpl("https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,webViewLink", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": `multipart/related; boundary=${boundary}` },
    body: new Uint8Array(multipartBody({ name: file.name, parents: [file.folderId], mimeType: file.mime }, file.mime, file.bytes, boundary)),
  });
  const j = (await r.json().catch(() => ({}))) as { id?: string; webViewLink?: string; error?: { message?: string } };
  if (!r.ok || !j.id) throw new Error(`Drive upload failed: ${j.error?.message ?? r.status}`);
  return { id: j.id, webViewLink: j.webViewLink };
}
