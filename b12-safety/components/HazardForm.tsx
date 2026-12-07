"use client";
import { useState } from "react";
import { useLang } from "@/lib/client/lang";
import { getGps } from "@/lib/client/device";

/** Hazard report stub (online only): note + optional photo + GPS → Safety Manager's inbox. */
export function HazardForm({ onClose }: { onClose: () => void }) {
  const { t } = useLang();
  const [note, setNote] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [state, setState] = useState<"idle" | "busy" | "sent">("idle");
  const [err, setErr] = useState<string | null>(null);

  async function send() {
    setErr(null);
    if (note.trim().length < 3) return setErr(t.hazardShort);
    if (photo && photo.size > 8 * 1024 * 1024) return setErr(t.hazardTooBig);
    if (!navigator.onLine) return setErr(t.hazardNeedsSignal);
    setState("busy");
    try {
      const fd = new FormData();
      fd.set("note", note.trim());
      if (photo) fd.set("photo", photo);
      const gps = await getGps();
      if (gps) { fd.set("lat", String(gps.lat)); fd.set("lng", String(gps.lng)); }
      const r = await fetch("/api/hazards", { method: "POST", body: fd });
      if (r.status === 401) { window.location.assign("/login"); return; }
      if (!r.ok) { setErr(r.status === 413 ? t.hazardTooBig : t.hazardFailed); setState("idle"); return; }
      setState("sent");
    } catch {
      setErr(t.hazardNeedsSignal);
      setState("idle");
    }
  }

  if (state === "sent") {
    return (
      <div className="flex flex-col gap-4 rounded-2xl bg-ok p-5 text-white" data-testid="hazard-sent">
        <p className="text-2xl font-black">✓ {t.hazardSent}</p>
        <button type="button" onClick={onClose} className="min-h-16 rounded-xl border-4 border-white bg-white text-xl font-black text-ink">{t.backHome}</button>
      </div>
    );
  }
  return (
    <section className="flex flex-col gap-4 rounded-2xl border-4 border-bad p-4" data-testid="hazard-form">
      <h2 className="text-2xl font-black">{t.hazardTitle}</h2>
      <p className="rounded-xl bg-red-50 p-3 text-lg font-bold text-bad">{t.hazardEmergency}</p>
      <label className="flex flex-col gap-2 text-lg font-bold">{t.hazardWhat}
        <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={4} maxLength={2000} data-testid="hazard-note"
          className="rounded-xl border-4 border-ink p-3 text-xl font-normal" />
      </label>
      <label className="flex flex-col gap-2 text-lg font-bold">{t.hazardPhoto}
        <input type="file" accept="image/*" capture="environment" data-testid="hazard-photo"
          onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} className="text-base font-normal" />
      </label>
      {err && <p role="alert" className="text-lg font-bold text-bad" data-testid="hazard-error">{err}</p>}
      <button type="button" disabled={state === "busy"} onClick={send} data-testid="hazard-send"
        className="min-h-16 rounded-xl border-4 border-ink bg-safety text-xl font-black disabled:opacity-50">{state === "busy" ? t.saving : t.hazardSend}</button>
      <button type="button" onClick={onClose} className="min-h-14 rounded-xl border-4 border-neutral-400 text-lg font-bold">{t.cancel}</button>
    </section>
  );
}
