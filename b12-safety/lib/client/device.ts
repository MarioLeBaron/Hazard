import { DeviceInfo } from "@/lib/sync/schema";
import type { z } from "zod";

export const APP_VERSION = "0.2.0";

export function deviceId(): string {
  try {
    let id = localStorage.getItem("device_id");
    if (!id) { id = crypto.randomUUID(); localStorage.setItem("device_id", id); }
    return id;
  } catch {
    return "unknown";
  }
}

export function deviceInfo(): z.infer<typeof DeviceInfo> {
  return { device_id: deviceId(), ua: navigator.userAgent.slice(0, 400), app_version: APP_VERSION };
}

/** Best-effort location. Never blocks signing: resolves null after 6 s or if denied. */
export function getGps(): Promise<{ lat: number; lng: number; acc: number } | null> {
  return new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    const t = setTimeout(() => resolve(null), 6000);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(t); resolve({ lat: p.coords.latitude, lng: p.coords.longitude, acc: Math.min(p.coords.accuracy, 100000) }); },
      () => { clearTimeout(t); resolve(null); },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300_000 },
    );
  });
}

export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function dataUrlToBytes(dataUrl: string): { b64: string; bytes: Uint8Array } {
  const b64 = dataUrl.split(",")[1] ?? "";
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { b64, bytes };
}
