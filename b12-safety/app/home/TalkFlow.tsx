"use client";
import { useEffect, useRef, useState } from "react";
import type { WeekTalk } from "@/lib/app/types";
import { useLang } from "@/lib/client/lang";
import { SignaturePad, type SignatureHandle } from "@/components/SignaturePad";
import { VideoBox } from "./VideoBox";
import { dataUrlToBytes, deviceInfo, getGps, sha256Hex } from "@/lib/client/device";
import { enqueue, syncNow } from "@/lib/client/outbox";
import { passed, QUIZ_LEN } from "@/lib/quiz";
import type { IndividualSignatureItem } from "@/lib/sync/schema";

type Step = "learn" | "points" | "quiz" | "result" | "sign" | "done";

const btn = "min-h-16 w-full rounded-xl border-4 border-ink px-4 text-xl font-black active:translate-y-0.5";

/** Video/script → 5 key points → quiz (3/3, retry) → signature → confirmation. All offline. */
export function TalkFlow({ talk, ownerId, onExit }: { talk: WeekTalk; ownerId: string; onExit: () => void }) {
  const { t, lang } = useLang();
  const c = talk.content[lang];
  const [step, setStep] = useState<Step>("learn");
  const [tab, setTab] = useState<"watch" | "read">("read");
  const [q, setQ] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>([null, null, null]);
  const [attempts, setAttempts] = useState(1);
  const [hasInk, setHasInk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ at: string; uploaded: boolean } | null>(null);
  const pad = useRef<SignatureHandle>(null);
  useEffect(() => { window.scrollTo(0, 0); }, [step, q]);

  const choose = (opt: number) => {
    const next = answers.map((a, i) => (i === q ? opt : a));
    setAnswers(next);
    if (q < QUIZ_LEN - 1) setQ(q + 1);
    else setStep("result");
  };

  async function sign() {
    const png = pad.current?.toPng();
    if (!png || busy) return;
    setBusy(true);
    try {
      const { b64, bytes } = dataUrlToBytes(png);
      const item: IndividualSignatureItem = {
        type: "signature", mode: "individual", id: crypto.randomUUID(),
        talk_version_id: talk.version_id, language: lang, signed_at: new Date().toISOString(),
        gps: await getGps(), device_info: deviceInfo(), png_b64: b64, sha256: await sha256Hex(bytes),
        quiz_answers: answers as number[], quiz_attempts: attempts,
      };
      await enqueue(item, ownerId); // saved on the device first, always
      let uploaded = false;
      if (navigator.onLine) {
        const r = await syncNow(ownerId);
        uploaded = r.left === 0 && r.rejected === 0 && !r.offline;
      }
      setResult({ at: item.signed_at, uploaded });
      setStep("done");
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <div className="flex items-center gap-3">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-ink text-xl font-black text-safety">{talk.number}</span>
      <h1 className="text-2xl font-black leading-tight">{c.title}</h1>
    </div>
  );

  return (
    <main className="mx-auto flex max-w-xl flex-col gap-5 p-5" data-testid={`step-${step}`}>
      {step !== "done" && (
        <button type="button" onClick={onExit} className="self-start text-lg font-bold underline">← {t.back}</button>
      )}

      {step === "learn" && (
        <>
          {header}
          <div className="grid grid-cols-2 gap-2" role="tablist">
            {(["read", "watch"] as const).map((k) => (
              <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                className={`min-h-14 rounded-xl border-4 border-ink text-lg font-bold ${tab === k ? "bg-ink text-white" : "bg-white"}`}>
                {k === "read" ? `📖 ${t.read}` : `▶ ${t.watch}`}
              </button>
            ))}
          </div>
          {tab === "read" ? (
            <div className="flex flex-col gap-4 text-xl leading-relaxed" data-testid="script">
              {c.script.split(/\n+/).map((para, i) => <p key={i}>{para}</p>)}
            </div>
          ) : (
            <VideoBox talk={talk} mode="play" />
          )}
          <button type="button" onClick={() => setStep("points")} className={`${btn} bg-safety`} data-testid="next-points">{t.nextKeyPoints} →</button>
        </>
      )}

      {step === "points" && (
        <>
          {header}
          <h2 className="text-xl font-black uppercase">{t.keyPoints}</h2>
          <ol className="flex flex-col gap-3">
            {c.key_points.map((k, i) => (
              <li key={i} className="flex gap-3 rounded-xl border-4 border-ink p-3 text-xl">
                <span className="font-black">{i + 1}.</span><span>{k}</span>
              </li>
            ))}
          </ol>
          <button type="button" onClick={() => { setQ(0); setStep("quiz"); }} className={`${btn} bg-safety`} data-testid="next-quiz">{t.nextQuiz} →</button>
        </>
      )}

      {step === "quiz" && (
        <>
          <p className="text-lg font-bold text-neutral-700">{t.question} {q + 1} {t.of} {QUIZ_LEN}</p>
          <h2 className="text-2xl font-black leading-snug" data-testid="question">{c.quiz[q].question}</h2>
          <div className="flex flex-col gap-3">
            {c.quiz[q].options.map((o, i) => (
              <button key={i} type="button" onClick={() => choose(i)} data-testid={`option-${i}`}
                className="min-h-20 rounded-xl border-4 border-ink bg-white px-4 py-3 text-left text-xl font-bold active:bg-safety">
                {o}
              </button>
            ))}
          </div>
        </>
      )}

      {step === "result" && (
        <>
          {passed(answers, talk.quiz_key) ? (
            <p className="rounded-xl bg-ok p-4 text-2xl font-black text-white" data-testid="quiz-passed">✓ {t.quizPassed}</p>
          ) : (
            <p className="rounded-xl border-4 border-bad bg-red-50 p-4 text-xl font-black text-bad" data-testid="quiz-failed">{t.quizFailed}</p>
          )}
          <ol className="flex flex-col gap-4">
            {c.quiz.map((qq, qi) => (
              <li key={qi} className="flex flex-col gap-2">
                <p className="text-lg font-bold">{qi + 1}. {qq.question}</p>
                {qq.options.map((o, oi) => {
                  const right = talk.quiz_key[qi] === oi;
                  const picked = answers[qi] === oi;
                  return (
                    <p key={oi} className={`rounded-lg border-2 px-3 py-2 text-lg ${right ? "border-ok bg-green-50 font-bold" : picked ? "border-bad bg-red-50 line-through" : "border-neutral-200"}`}>
                      {right ? "✓ " : picked ? "✗ " : ""}{o}
                    </p>
                  );
                })}
              </li>
            ))}
          </ol>
          {passed(answers, talk.quiz_key) ? (
            <button type="button" onClick={() => setStep("sign")} className={`${btn} bg-safety`} data-testid="go-sign">{t.goSign} →</button>
          ) : (
            <button type="button" onClick={() => { setAnswers([null, null, null]); setQ(0); setAttempts((a) => a + 1); setStep("quiz"); }}
              className={`${btn} bg-safety`} data-testid="try-again">↻ {t.tryAgain}</button>
          )}
        </>
      )}

      {step === "sign" && (
        <>
          {header}
          <p className="rounded-xl border-4 border-ink bg-yellow-50 p-4 text-xl font-bold">{t.attest}</p>
          <SignaturePad ref={pad} label={t.signHere} clearLabel={t.clear} onChange={(empty) => setHasInk(!empty)} />
          <button type="button" disabled={!hasInk || busy} onClick={sign} data-testid="sign"
            className={`${btn} bg-safety disabled:opacity-40`}>
            {busy ? t.saving : `✍ ${t.sign}`}
          </button>
        </>
      )}

      {step === "done" && result && (
        <div className="flex flex-col items-center gap-5 rounded-2xl bg-ok p-6 text-center text-white" data-testid="done">
          <span className="text-7xl">✓</span>
          <p className="text-3xl font-black">{t.done}</p>
          <p className="text-xl">{c.title}</p>
          <p className="text-xl">{t.signedAt} {new Date(result.at).toLocaleTimeString(lang === "es" ? "es-MX" : "en-US", { hour: "numeric", minute: "2-digit" })}</p>
          <p className="rounded-xl bg-white p-3 text-lg font-bold text-ink" data-testid="done-status">
            {result.uploaded ? `☁ ${t.uploaded}` : `📱 ${t.savedOffline}`}
          </p>
          <button type="button" onClick={onExit} className={`${btn} border-white bg-white text-ink`}>{t.backHome}</button>
        </div>
      )}
    </main>
  );
}
