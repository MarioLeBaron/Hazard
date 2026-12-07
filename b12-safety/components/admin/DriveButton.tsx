"use client";
import { useState } from "react";

type Labels = { send: string; ok: string; skipped: string; error: string };

/** Saves the week's files (reports bucket + Google Drive if set up) and says what happened. */
export function DriveButton({ week, labels }: { week: string; labels: Labels }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <button type="button" disabled={busy} data-testid="send-drive"
        className="min-h-12 self-start rounded-lg border-2 border-ink bg-white px-4 font-bold disabled:opacity-50"
        onClick={async () => {
          setBusy(true); setMsg(null);
          try {
            const r = await fetch("/api/reports/week/drive", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ week }) });
            const j = await r.json();
            if (!r.ok) setMsg({ ok: false, text: labels.error + (j.error ?? r.status) });
            else if (j.drive.status === "ok") setMsg({ ok: true, text: labels.ok });
            else if (j.drive.status === "skipped") setMsg({ ok: true, text: labels.skipped + j.drive.message });
            else setMsg({ ok: false, text: labels.error + j.drive.message });
          } catch (e) {
            setMsg({ ok: false, text: labels.error + (e as Error).message });
          } finally { setBusy(false); }
        }}>
        {busy ? "…" : `☁ ${labels.send}`}
      </button>
      {msg && <p role="status" data-testid="drive-result" className={`break-words font-bold ${msg.ok ? "text-ok" : "text-bad"}`}>{msg.text}</p>}
    </div>
  );
}
