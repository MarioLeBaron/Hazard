"use client";
import { useEffect, useState } from "react";
import type { WeekTalk } from "@/lib/app/types";
import { useLang } from "@/lib/client/lang";
import { downloadVideo, fmtMB, getSavedVideo, isWifi, remoteVideoSize } from "@/lib/client/video";

/** Shows the saved video (works offline) or a download button with the size. Auto-downloads on Wi-Fi. */
export function VideoBox({ talk, mode, lang: forced }: { talk: WeekTalk; mode: "manage" | "play"; lang?: "en" | "es" }) {
  const { t, lang: uiLang } = useLang();
  const lang = forced ?? uiLang;
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [size, setSize] = useState<number | null | undefined>(undefined); // undefined = checking
  const [pct, setPct] = useState<number | null>(null);
  const [err, setErr] = useState(false);
  const url = talk.video[lang];

  useEffect(() => {
    let alive = true;
    let objUrl: string | null = null;
    setBlobUrl(null); setSize(undefined); setPct(null); setErr(false);
    (async () => {
      const saved = await getSavedVideo(talk.version_id, lang);
      if (saved) { objUrl = URL.createObjectURL(saved); if (alive) { setBlobUrl(objUrl); setSize(saved.size); } return; }
      const s = navigator.onLine ? await remoteVideoSize(url) : null;
      if (!alive) return;
      setSize(s);
      if (s && mode === "manage" && isWifi()) start();
    })();
    return () => { alive = false; if (objUrl) URL.revokeObjectURL(objUrl); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [talk.version_id, lang, url, mode]);

  async function start() {
    setErr(false); setPct(0);
    try {
      const b = await downloadVideo(url, talk.version_id, lang, setPct);
      setBlobUrl(URL.createObjectURL(b));
    } catch { setErr(true); }
    setPct(null);
  }

  if (size === undefined) return <p className="text-lg text-neutral-600">{t.loading}</p>;
  if (mode === "play") {
    if (blobUrl || size) return <video src={blobUrl ?? url} controls playsInline preload="metadata" className="w-full rounded-xl border-4 border-ink bg-black" data-testid="talk-video" />;
    return <p className="rounded-xl border-4 border-dashed border-neutral-400 p-4 text-lg">{t.videoNotAvailable}</p>;
  }
  if (blobUrl) return <p className="text-lg font-bold text-ok" data-testid="video-saved">✓ {t.videoSaved} ({fmtMB(size ?? 0)})</p>;
  if (!size) return <p className="text-lg text-neutral-600">{t.videoNotAvailable}</p>;
  return (
    <div className="flex flex-col gap-1">
      <button type="button" disabled={pct !== null} onClick={start}
        className="min-h-16 rounded-xl border-4 border-ink bg-white px-4 text-lg font-bold disabled:opacity-60">
        {pct !== null ? `${t.downloading} ${pct}%` : `⬇ ${t.downloadVideo} (${fmtMB(size)})`}
      </button>
      <span className="text-base text-neutral-600">{err ? t.serverError : t.wifiHint}</span>
    </div>
  );
}
