import { db } from "./db";

/** One week's video per language lives on the device; everything older is removed (D6). */
export const videoKey = (versionId: string, lang: "en" | "es") => `${versionId}:${lang}`;

export async function getSavedVideo(versionId: string, lang: "en" | "es"): Promise<Blob | null> {
  return (await db().videos.get(videoKey(versionId, lang)))?.blob ?? null;
}

/** Size in bytes, or null if the file isn't uploaded yet / no signal. */
export async function remoteVideoSize(url: string): Promise<number | null> {
  try {
    const r = await fetch(url, { method: "HEAD", cache: "no-store" });
    if (!r.ok) return null;
    const n = Number(r.headers.get("content-length"));
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export async function downloadVideo(url: string, versionId: string, lang: "en" | "es", onProgress?: (pct: number) => void): Promise<Blob> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok || !r.body) throw new Error(`video ${r.status}`);
  const total = Number(r.headers.get("content-length")) || 0;
  const reader = r.body.getReader();
  const parts: Uint8Array[] = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    if (total) onProgress?.(Math.round((got / total) * 100));
  }
  const blob = new Blob(parts as BlobPart[], { type: r.headers.get("content-type") || "video/mp4" });
  await db().transaction("rw", db().videos, async () => {
    await db().videos.where("version_id").notEqual(versionId).delete(); // old weeks go
    await db().videos.put({ key: videoKey(versionId, lang), version_id: versionId, lang, blob, size: blob.size, saved_at: new Date().toISOString() });
  });
  return blob;
}

export const isWifi = () =>
  (navigator as Navigator & { connection?: { type?: string } }).connection?.type === "wifi";

export const fmtMB = (bytes: number) => `${(bytes / 1_048_576).toFixed(bytes < 10_485_760 ? 1 : 0)} MB`;
