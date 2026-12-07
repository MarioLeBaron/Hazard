"use client";
import { useEffect, useState } from "react";
import { counts, OUTBOX_EVENT, syncNow } from "@/lib/client/outbox";
import { useLang } from "@/lib/client/lang";

/**
 * Always-visible upload status. Also drives syncing: on mount, when signal comes back,
 * and every 60 s while something is waiting (iOS has no Background Sync).
 */
export function SyncBadge({ ownerId, onNeedLogin }: { ownerId: string; onNeedLogin?: () => void }) {
  const { t } = useLang();
  const [c, setC] = useState({ pending: 0, rejected: 0 });
  const [online, setOnline] = useState(true);

  useEffect(() => {
    let alive = true;
    const refresh = async () => { const n = await counts(ownerId); if (alive) setC(n); };
    const sync = async () => {
      if (!navigator.onLine) return;
      const r = await syncNow(ownerId);
      if (r.needLogin) onNeedLogin?.();
      refresh();
    };
    setOnline(navigator.onLine);
    const on = () => { setOnline(true); sync(); };
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener(OUTBOX_EVENT, refresh);
    refresh().then(sync);
    const timer = setInterval(async () => { if ((await counts(ownerId)).pending > 0) sync(); }, 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener(OUTBOX_EVENT, refresh);
    };
  }, [ownerId, onNeedLogin]);

  const tone = c.rejected ? "bg-bad text-white" : c.pending ? "bg-safety text-ink" : online ? "bg-ok text-white" : "bg-neutral-700 text-white";
  return (
    <div role="status" data-testid="sync-badge" className={`flex min-h-12 flex-wrap items-center justify-center gap-x-3 px-4 py-1 text-lg font-bold ${tone}`}>
      {!online && <span className="whitespace-nowrap rounded-full bg-ink px-3 text-white">● {t.offline}</span>}
      {c.rejected > 0 ? <span className="text-center">⚠ {c.rejected} {t.notAccepted}</span>
        : c.pending > 0 ? <span className="whitespace-nowrap">⏳ {c.pending} {t.waitingUpload}</span>
        : <span className="whitespace-nowrap">✓ {t.allUploaded}</span>}
    </div>
  );
}
