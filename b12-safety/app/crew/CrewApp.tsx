"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import type { CrewBundle, WeekTalk } from "@/lib/app/types";
import { AppHeader } from "@/components/AppHeader";
import { SyncBadge } from "@/components/SyncBadge";
import { SignaturePad, type SignatureHandle } from "@/components/SignaturePad";
import { useLang } from "@/lib/client/lang";
import { db } from "@/lib/client/db";
import { counts } from "@/lib/client/outbox";
import { dataUrlToBytes, deviceInfo, getGps, sha256Hex } from "@/lib/client/device";
import { discardDraft, finishMeeting, loadDraft, saveDraft, type MeetingDraft } from "@/lib/client/meeting";
import { END_EN, END_ES } from "@/lib/content/schema";
import { VideoBox } from "../home/VideoBox";

type View = "home" | "setup" | "present" | "roster" | "sign" | "summary";
const cacheKey = (owner: string) => `crew-bundle:${owner}`;
const big = "min-h-16 w-full rounded-xl border-4 border-ink px-4 text-xl font-black active:translate-y-0.5 disabled:opacity-40";

/** Foreman tablet: run a toolbox meeting, collect signatures, works fully offline. No quiz (D4). */
export function CrewApp({ ownerId }: { ownerId: string }) {
  const { t, lang } = useLang();
  const [bundle, setBundle] = useState<CrewBundle | null>(null);
  const [draft, setDraft] = useState<MeetingDraft | null>(null);
  const [view, setView] = useState<View>("home");
  const [signer, setSigner] = useState<{ employee_id: string | null; full_name: string } | null>(null);
  const [summary, setSummary] = useState<{ draft: MeetingDraft; uploaded: boolean } | null>(null);

  const load = useCallback(async () => {
    const cached = await db().kv.get(cacheKey(ownerId));
    if (cached) setBundle(cached.value as CrewBundle);
    setDraft(await loadDraft(ownerId));
    if (!navigator.onLine) return;
    try {
      const r = await fetch("/api/crew/bundle", { cache: "no-store" });
      if (r.status === 401) { window.location.assign("/login"); return; }
      if (!r.ok) return;
      const fresh = (await r.json()) as CrewBundle;
      await db().kv.put({ key: cacheKey(ownerId), value: fresh, saved_at: new Date().toISOString() });
      setBundle(fresh);
    } catch { /* offline */ }
  }, [ownerId]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => { window.scrollTo(0, 0); }, [view]);

  const update = async (d: MeetingDraft) => { setDraft(d); await saveDraft(ownerId, d); };
  const needLogin = useCallback(() => window.location.assign("/login"), []);

  async function logout() {
    const c = await counts(ownerId);
    if ((c.pending > 0 || draft) && !window.confirm(t.logoutPending)) return;
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    await db().kv.delete(cacheKey(ownerId));
    try { for (const k of await caches.keys()) if (k.startsWith("b12-pages")) await caches.delete(k); } catch {}
    window.location.assign("/login");
  }

  const shell = (body: React.ReactNode) => (
    <>
      <AppHeader title={t.crewMode} />
      <SyncBadge ownerId={ownerId} onNeedLogin={needLogin} />
      <main className="mx-auto flex max-w-3xl flex-col gap-5 p-5">{body}</main>
    </>
  );

  if (!bundle) return shell(<p className="text-xl">{t.loading}</p>);

  // ------------------------------------------------------------------ home
  if (view === "home") {
    return shell(
      <>
        <h1 className="text-3xl font-black">{t.hello}, {bundle.me.full_name.split(" ")[0]}</h1>
        {draft ? (
          <section className="flex flex-col gap-3 rounded-2xl border-4 border-safety bg-yellow-50 p-4" data-testid="draft-card">
            <p className="text-xl font-bold">{t.meetingInProgress}</p>
            <p className="text-lg">{draft.crew_name} · #{draft.talk.number} {draft.talk.content[lang].title} · {draft.sigs.length} {t.signedCount}</p>
            <button type="button" className={`${big} bg-safety`} onClick={() => setView("roster")} data-testid="resume">{t.resume} →</button>
            {draft.sigs.length === 0 && (
              <button type="button" className={`${big} bg-white`} onClick={async () => { if (window.confirm(t.discardConfirm)) { await discardDraft(ownerId); setDraft(null); } }}>{t.discard}</button>
            )}
          </section>
        ) : bundle.crews.length === 0 ? (
          <p className="text-xl" data-testid="no-crews">{t.noCrews}</p>
        ) : (
          <button type="button" className={`${big} min-h-24 bg-safety text-2xl`} onClick={() => setView("setup")} data-testid="new-meeting">
            👷 {t.newMeeting}
          </button>
        )}
        <ul className="flex flex-col gap-2">
          {bundle.crews.map((c) => (
            <li key={c.id} className="rounded-xl border-2 border-neutral-300 p-3 text-lg">
              <span className="font-bold">{c.name}</span> · {c.roster.length} {t.people}
            </li>
          ))}
        </ul>
        <a href="/home" className={`${big} flex items-center justify-center bg-white`}>{t.myTalk}</a>
        <button type="button" onClick={logout} className="min-h-16 rounded-xl border-4 border-neutral-400 text-lg font-bold text-neutral-700">{t.logout}</button>
      </>,
    );
  }

  // ------------------------------------------------------------------ setup
  if (view === "setup") {
    return shell(<Setup bundle={bundle} onCancel={() => setView("home")} onBegin={async (d) => { await update(d); setView("present"); }} />);
  }

  if (!draft && view !== "summary") return shell(<button type="button" className={`${big} bg-white`} onClick={() => setView("home")}>{t.backHome}</button>);

  // ------------------------------------------------------------------ present
  if (view === "present" && draft) {
    const c = draft.talk.content[draft.language];
    return shell(
      <>
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-ink text-2xl font-black text-safety">{draft.talk.number}</span>
          <h1 className="text-3xl font-black leading-tight">{c.title}</h1>
        </div>
        <VideoBox talk={draft.talk} mode="play" lang={draft.language} />
        <div className="flex flex-col gap-4 text-2xl leading-relaxed" data-testid="present-script">
          {c.script.split(/\n+/).map((p, i) => <p key={i}>{p}</p>)}
        </div>
        <h2 className="text-2xl font-black uppercase">{t.keyPoints}</h2>
        <ol className="flex flex-col gap-3">
          {c.key_points.map((k, i) => <li key={i} className="rounded-xl border-4 border-ink p-3 text-2xl"><b>{i + 1}.</b> {k}</li>)}
        </ol>
        <label className="flex flex-col gap-2">
          <span className="text-2xl font-black">{draft.language === "es" ? END_ES : END_EN}</span>
          <textarea value={draft.notes} onChange={(e) => void update({ ...draft, notes: e.target.value })} rows={3} maxLength={2000}
            placeholder={t.hazardNote} className="rounded-xl border-4 border-ink p-3 text-xl" data-testid="hazard-notes" />
        </label>
        <button type="button" className={`${big} bg-safety`} onClick={() => setView("roster")} data-testid="to-roster">{t.toSignIn} →</button>
      </>,
    );
  }

  // ------------------------------------------------------------------ roster
  if (view === "roster" && draft) {
    const signedIds = new Set(draft.sigs.map((s) => s.employee_id).filter(Boolean));
    const guests = draft.sigs.filter((s) => !s.employee_id);
    return shell(
      <>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h1 className="text-3xl font-black">{t.tapYourName}</h1>
          <p className="text-xl font-bold" data-testid="signed-count">{draft.sigs.length} / {draft.roster.length + guests.length} {t.signedCount}</p>
        </div>
        <p className="text-lg text-neutral-700">{draft.crew_name} · #{draft.talk.number} {draft.talk.content[draft.language].title}</p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {draft.roster.map((p) => {
            const done = signedIds.has(p.id);
            return (
              <button key={p.id} type="button" disabled={done} onClick={() => { setSigner({ employee_id: p.id, full_name: p.full_name }); setView("sign"); }}
                className={`min-h-20 rounded-xl border-4 px-4 text-left text-2xl font-black ${done ? "border-ok bg-green-50 text-ok" : "border-ink bg-white active:bg-safety"}`}
                data-testid={`roster-${p.id}`}>
                {done ? "✓ " : ""}{p.full_name}{done && <span className="block text-base font-bold">{t.alreadySigned}</span>}
              </button>
            );
          })}
          {guests.map((g) => (
            <div key={g.id} className="min-h-20 rounded-xl border-4 border-warn bg-orange-50 px-4 py-2 text-2xl font-black text-warn">
              ✓ {g.full_name}<span className="block text-base font-bold">{t.guestFlag}</span>
            </div>
          ))}
        </div>
        <GuestAdd onAdd={(name) => { setSigner({ employee_id: null, full_name: name }); setView("sign"); }} />
        <button type="button" className={`${big} bg-ink text-white`} disabled={draft.sigs.length === 0} data-testid="finish"
          onClick={async () => {
            if (!window.confirm(t.finishConfirm)) return;
            const d = draft;
            const r = await finishMeeting(ownerId, d);
            setSummary({ draft: d, uploaded: !!r && r.left === 0 && r.rejected === 0 && !r.offline });
            setDraft(null);
            setView("summary");
          }}>
          ✔ {t.finish}
        </button>
        <button type="button" className="self-start text-lg font-bold underline" onClick={() => setView("present")}>← {t.back}</button>
      </>,
    );
  }

  // ------------------------------------------------------------------ sign
  if (view === "sign" && draft && signer) {
    return shell(
      <SignOne name={signer.full_name} guest={!signer.employee_id} talkTitle={draft.talk.content[draft.language].title}
        onCancel={() => { setSigner(null); setView("roster"); }}
        onSigned={async (png) => {
          const { b64, bytes } = dataUrlToBytes(png);
          await update({
            ...draft,
            sigs: [...draft.sigs, {
              id: crypto.randomUUID(), employee_id: signer.employee_id, guest_name: signer.employee_id ? null : signer.full_name,
              full_name: signer.full_name, signed_at: new Date().toISOString(), png_b64: b64, sha256: await sha256Hex(bytes),
            }],
          });
          setSigner(null);
          setView("roster");
        }} />,
    );
  }

  // ------------------------------------------------------------------ summary
  if (view === "summary" && summary) {
    const d = summary.draft;
    const signed = new Set(d.sigs.map((s) => s.employee_id));
    const absent = d.roster.filter((p) => !signed.has(p.id));
    const guests = d.sigs.filter((s) => !s.employee_id);
    return shell(
      <div className="flex flex-col gap-4" data-testid="summary">
        <div className="rounded-2xl bg-ok p-5 text-center text-white">
          <p className="text-5xl">✓</p>
          <p className="text-3xl font-black">{t.meetingSaved}</p>
          <p className="text-xl">{d.crew_name} · #{d.talk.number} {d.talk.content[lang].title}</p>
          <p className="mt-3 rounded-xl bg-white p-3 text-lg font-bold text-ink" data-testid="summary-status">{summary.uploaded ? `☁ ${t.uploaded}` : `📱 ${t.savedOffline}`}</p>
        </div>
        <SummaryList title={`${t.signedList} (${d.sigs.length - guests.length})`} names={d.sigs.filter((s) => s.employee_id).map((s) => s.full_name)} empty={t.noOne} />
        <SummaryList title={`${t.absentList} (${absent.length})`} names={absent.map((p) => p.full_name)} empty={t.noOne} tone="bad" />
        {guests.length > 0 && <SummaryList title={`${t.guests} (${guests.length})`} names={guests.map((g) => g.full_name)} empty="" tone="warn" />}
        <button type="button" className={`${big} bg-safety`} onClick={() => { setSummary(null); setView("setup"); }}>{t.startAnother}</button>
        <button type="button" className={`${big} bg-white`} onClick={() => { setSummary(null); setView("home"); }}>{t.backHome}</button>
      </div>,
    );
  }
  return null;
}

function SummaryList({ title, names, empty, tone }: { title: string; names: string[]; empty: string; tone?: "bad" | "warn" }) {
  const color = tone === "bad" ? "border-bad" : tone === "warn" ? "border-warn" : "border-ok";
  return (
    <section className={`rounded-xl border-4 ${color} p-3`}>
      <h2 className="text-xl font-black">{title}</h2>
      <p className="text-lg">{names.length ? names.join(" · ") : empty}</p>
    </section>
  );
}

function GuestAdd({ onAdd }: { onAdd: (name: string) => void }) {
  const { t } = useLang();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  if (!open) return <button type="button" className={`${big} bg-white`} onClick={() => setOpen(true)} data-testid="add-guest">{t.addGuest}</button>;
  return (
    <div className="flex flex-col gap-3 rounded-xl border-4 border-warn p-4">
      <label className="text-xl font-bold" htmlFor="guest-name">{t.guestName}</label>
      <input id="guest-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="off"
        className="min-h-16 rounded-xl border-4 border-ink px-4 text-2xl" data-testid="guest-name" />
      <p className="text-base text-warn">{t.guestFlag}</p>
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={`${big} bg-white`} onClick={() => { setOpen(false); setName(""); }}>{t.cancel}</button>
        <button type="button" className={`${big} bg-safety`} disabled={name.trim().length < 2} onClick={() => onAdd(name.trim())} data-testid="guest-next">{t.next}</button>
      </div>
    </div>
  );
}

function SignOne({ name, guest, talkTitle, onCancel, onSigned }: { name: string; guest: boolean; talkTitle: string; onCancel: () => void; onSigned: (png: string) => Promise<void> }) {
  const { t } = useLang();
  const pad = useRef<SignatureHandle>(null);
  const [ink, setInk] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <p className="text-xl">{t.handTablet}</p>
      <h1 className="text-4xl font-black" data-testid="signer-name">{name}</h1>
      {guest && <p className="text-lg font-bold text-warn">{t.guestFlag}</p>}
      <p className="rounded-xl border-4 border-ink bg-yellow-50 p-4 text-xl font-bold">{t.attest} <span className="font-normal">({talkTitle})</span></p>
      <SignaturePad ref={pad} label={t.signHere} clearLabel={t.clear} onChange={(empty) => setInk(!empty)} />
      <div className="grid grid-cols-2 gap-3">
        <button type="button" className={`${big} bg-white`} onClick={onCancel}>{t.cancel}</button>
        <button type="button" className={`${big} bg-safety`} disabled={!ink || busy} data-testid="crew-sign"
          onClick={async () => { const png = pad.current?.toPng(); if (!png) return; setBusy(true); try { await onSigned(png); } finally { setBusy(false); } }}>
          ✍ {t.sign}
        </button>
      </div>
    </>
  );
}

function Setup({ bundle, onCancel, onBegin }: { bundle: CrewBundle; onCancel: () => void; onBegin: (d: MeetingDraft) => Promise<void> }) {
  const { t, lang } = useLang();
  const [crewId, setCrewId] = useState(bundle.crews[0]?.id ?? "");
  const crew = bundle.crews.find((c) => c.id === crewId)!;
  const [jobsiteId, setJobsiteId] = useState(crew?.default_jobsite_id ?? bundle.jobsites[0]?.id ?? "");
  const [talkId, setTalkId] = useState<string | null>(crew?.week_talk_id ?? null);
  const [talk, setTalk] = useState<WeekTalk | null>(bundle.talks.find((x) => x.talk_id === crew?.week_talk_id) ?? null);
  const [presentLang, setPresentLang] = useState<"en" | "es">(lang);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const pickCrew = (id: string) => {
    setCrewId(id);
    const c = bundle.crews.find((x) => x.id === id)!;
    setJobsiteId(c.default_jobsite_id ?? bundle.jobsites[0]?.id ?? "");
    setTalkId(c.week_talk_id);
    setTalk(bundle.talks.find((x) => x.talk_id === c.week_talk_id) ?? null);
  };
  const pickTalk = async (id: string) => {
    setTalkId(id);
    setErr(null);
    const local = bundle.talks.find((x) => x.talk_id === id);
    if (local) return setTalk(local);
    setTalk(null);
    try {
      const r = await fetch(`/api/talks/${id}`);
      if (!r.ok) throw new Error();
      setTalk(await r.json());
    } catch { setErr(t.needSignal); }
  };

  const sel = "min-h-16 w-full rounded-xl border-4 border-ink bg-white px-3 text-xl font-bold";
  return (
    <>
      <h1 className="text-3xl font-black">{t.newMeeting}</h1>
      {bundle.crews.length > 1 && (
        <label className="flex flex-col gap-1"><span className="text-lg font-bold">{t.pickCrew}</span>
          <select className={sel} value={crewId} onChange={(e) => pickCrew(e.target.value)} data-testid="pick-crew">
            {bundle.crews.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1"><span className="text-lg font-bold">{t.pickJobsite}</span>
        <select className={sel} value={jobsiteId} onChange={(e) => setJobsiteId(e.target.value)} data-testid="pick-jobsite">
          {bundle.jobsites.map((j) => <option key={j.id} value={j.id}>{j.name}</option>)}
        </select>
      </label>
      <label className="flex flex-col gap-1"><span className="text-lg font-bold">{t.pickTalk}</span>
        <select className={sel} value={talkId ?? ""} onChange={(e) => void pickTalk(e.target.value)} data-testid="pick-talk">
          {!talkId && <option value="">—</option>}
          {bundle.library.map((l) => (
            <option key={l.talk_id} value={l.talk_id}>
              #{l.number} {l.title[lang]}{l.talk_id === crew?.week_talk_id ? ` ★ ${t.thisWeek}` : ""}
            </option>
          ))}
        </select>
      </label>
      {!crew?.week_talk_id && <p className="text-lg text-warn">{t.noTalkAssigned}</p>}
      {crew?.week_talk_id && talkId === crew.week_talk_id && !bundle.week.released && <p className="text-lg text-warn">{t.notSentYet}</p>}
      {err && <p className="text-lg font-bold text-bad">{err}</p>}
      <div className="flex flex-col gap-1">
        <span className="text-lg font-bold">{t.presentIn}</span>
        <div className="grid grid-cols-2 gap-3">
          {(["en", "es"] as const).map((l) => (
            <button key={l} type="button" onClick={() => setPresentLang(l)}
              className={`min-h-16 rounded-xl border-4 border-ink text-xl font-bold ${presentLang === l ? "bg-ink text-white" : "bg-white"}`}>
              {l === "en" ? "English" : "Español"}
            </button>
          ))}
        </div>
      </div>
      <button type="button" className={`${big} bg-safety`} disabled={!talk || !jobsiteId || !crew || busy} data-testid="begin"
        onClick={async () => {
          setBusy(true);
          try {
            await onBegin({
              id: crypto.randomUUID(), crew_id: crew.id, crew_name: crew.name, jobsite_id: jobsiteId,
              jobsite_name: bundle.jobsites.find((j) => j.id === jobsiteId)?.name ?? "", talk: talk!, language: presentLang,
              started_at: new Date().toISOString(), gps: await getGps(), device_info: deviceInfo(), notes: "",
              roster: crew.roster.map((p) => ({ id: p.id, full_name: p.full_name })), sigs: [],
            });
          } finally { setBusy(false); }
        }}>
        {t.begin} →
      </button>
      <button type="button" className="self-start text-lg font-bold underline" onClick={onCancel}>← {t.back}</button>
    </>
  );
}
