"use client";
import { useCallback, useEffect, useState } from "react";
import type { Bootstrap } from "@/lib/app/types";
import { AppHeader } from "@/components/AppHeader";
import { SyncBadge } from "@/components/SyncBadge";
import { useLang } from "@/lib/client/lang";
import { db } from "@/lib/client/db";
import { counts, OUTBOX_EVENT } from "@/lib/client/outbox";
import { categoryLabel } from "@/lib/i18n/dict";
import { VideoBox } from "./VideoBox";
import { TalkFlow } from "./TalkFlow";
import { HazardForm } from "@/components/HazardForm";

const cacheKey = (owner: string) => `bootstrap:${owner}`;

/** Employee home + talk flow in one page, so it keeps working with no signal. */
export function EmployeeApp({ ownerId }: { ownerId: string }) {
  const { t, lang } = useLang();
  const [data, setData] = useState<Bootstrap | null>(null);
  const [view, setView] = useState<"home" | "talk" | "hazard">("home");
  const [pendingSigned, setPendingSigned] = useState(false);

  const load = useCallback(async () => {
    const cached = await db().kv.get(cacheKey(ownerId));
    if (cached) setData(cached.value as Bootstrap);
    if (!navigator.onLine) return;
    try {
      const r = await fetch("/api/me/bootstrap", { cache: "no-store" });
      if (r.status === 401) { window.location.assign("/login"); return; }
      if (!r.ok) return;
      const fresh = (await r.json()) as Bootstrap;
      await db().kv.put({ key: cacheKey(ownerId), value: fresh, saved_at: new Date().toISOString() });
      setData(fresh);
    } catch { /* offline: keep cached */ }
  }, [ownerId]);

  // A signature still waiting in the outbox counts as "signed" on this phone.
  const checkPending = useCallback(async () => {
    if (!data?.talk) return setPendingSigned(false);
    const rows = await db().outbox.toArray();
    setPendingSigned(rows.some((r) => r.owner_id === ownerId && r.item.type === "signature" && r.item.talk_version_id === data.talk!.version_id));
  }, [data, ownerId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    void checkPending();
    const h = () => { void checkPending(); void (async () => { if ((await counts(ownerId)).pending === 0 && navigator.onLine) void load(); })(); };
    window.addEventListener(OUTBOX_EVENT, h);
    return () => window.removeEventListener(OUTBOX_EVENT, h);
  }, [checkPending, load, ownerId]);

  const needLogin = useCallback(() => window.location.assign("/login"), []);

  async function logout() {
    const c = await counts(ownerId);
    if (c.pending > 0 && !window.confirm(t.logoutPending)) return;
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    await db().kv.delete(cacheKey(ownerId));
    try { for (const k of await caches.keys()) if (k.startsWith("b12-pages")) await caches.delete(k); } catch {}
    window.location.assign("/login");
  }

  if (!data) {
    return (<><AppHeader /><SyncBadge ownerId={ownerId} onNeedLogin={needLogin} /><p className="p-5 text-xl">{t.loading}</p></>);
  }

  if (view === "talk" && data.talk) {
    return (
      <>
        <AppHeader />
        <SyncBadge ownerId={ownerId} onNeedLogin={needLogin} />
        <TalkFlow talk={data.talk} ownerId={ownerId} onExit={() => { setView("home"); void checkPending(); }} />
      </>
    );
  }

  if (view === "hazard") {
    return (
      <>
        <AppHeader />
        <main className="mx-auto flex max-w-xl flex-col gap-5 p-5"><HazardForm onClose={() => setView("home")} /></main>
      </>
    );
  }

  const signed = data.signed_this_week || pendingSigned;
  const c = data.talk?.content[lang];
  const fmt = (iso: string) => new Date(iso).toLocaleString(lang === "es" ? "es-MX" : "en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });

  return (
    <>
      <AppHeader />
      <SyncBadge ownerId={ownerId} onNeedLogin={needLogin} />
      <main className="mx-auto flex max-w-xl flex-col gap-5 p-5">
        <div>
          <p className="text-2xl font-black">{t.hello}, {data.me.full_name.split(" ")[0]}</p>
          <p className="text-lg text-neutral-700">
            {data.me.crew_name ? `${t.crew}: ${data.me.crew_name} · ` : ""}{t.week} {new Date(`${data.week.week_start}T12:00:00`).toLocaleDateString(lang === "es" ? "es-MX" : "en-US", { month: "short", day: "numeric" })}
          </p>
        </div>

        <section className="flex flex-col gap-4 rounded-2xl border-4 border-ink p-4" data-testid="week-card">
          <h2 className="text-xl font-black uppercase tracking-wide">{t.thisWeek}</h2>
          {!data.talk || !c ? (
            <p className="text-lg" data-testid="no-talk">{t.noTalkYet}</p>
          ) : (
            <>
              <div className="flex items-start gap-3">
                <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-ink text-2xl font-black text-safety">{data.talk.number}</span>
                <div>
                  <p className="text-2xl font-black leading-tight" data-testid="talk-title">{c.title}</p>
                  <p className="text-lg text-neutral-700">{categoryLabel(data.talk.category, lang)}</p>
                </div>
              </div>
              {data.week.note[lang] && <p className="rounded-xl bg-yellow-50 p-3 text-lg">{data.week.note[lang]}</p>}
              {signed ? (
                <p className="flex min-h-16 items-center justify-center rounded-xl bg-ok text-xl font-black text-white" data-testid="signed-banner">✓ {t.signedThisWeek}</p>
              ) : (
                <button type="button" onClick={() => setView("talk")} data-testid="start-talk"
                  className="min-h-20 rounded-xl border-4 border-ink bg-safety text-2xl font-black active:translate-y-0.5">
                  {t.startTalk} →
                </button>
              )}
              <VideoBox talk={data.talk} mode="manage" />
            </>
          )}
        </section>

        <button type="button" onClick={() => setView("hazard")} data-testid="report-hazard"
          className="min-h-16 rounded-xl border-4 border-bad bg-white text-xl font-black text-bad active:translate-y-0.5">{t.reportHazard}</button>

        <section className="flex flex-col gap-2">
          <h2 className="text-xl font-black">{t.history}</h2>
          {data.history.length === 0 ? <p className="text-lg">{t.noHistory}</p> : (
            <ul className="flex flex-col gap-2" data-testid="history">
              {data.history.map((h) => (
                <li key={h.id} className="flex items-center gap-3 rounded-xl border-2 border-neutral-300 p-3">
                  <span className="text-2xl text-ok">✓</span>
                  <div className="min-w-0">
                    <p className="truncate text-lg font-bold">{h.number ? `#${h.number} ` : ""}{h.title?.[lang] ?? ""}</p>
                    <p className="text-base text-neutral-700">{fmt(h.signed_at)} · {h.mode === "crew" ? t.crewMeeting : t.onMyPhone}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="text-base text-neutral-600">{t.installHint}</p>
        <button type="button" onClick={logout} className="min-h-16 rounded-xl border-4 border-neutral-400 text-lg font-bold text-neutral-700">{t.logout}</button>
      </main>
    </>
  );
}
