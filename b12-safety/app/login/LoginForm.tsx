"use client";
import { useState } from "react";
import { AppHeader } from "@/components/AppHeader";
import { Keypad } from "@/components/Keypad";
import { useLang } from "@/lib/client/lang";

const fmtPhone = (d: string) =>
  d.length <= 3 ? d : d.length <= 6 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6, 10)}`;

export function LoginForm() {
  const { t } = useLang();
  const [step, setStep] = useState<"phone" | "pin">("phone");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(p: string) {
    if (!navigator.onLine) { setMsg(t.offlineLogin); setPin(""); return; }
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/auth/pin-login", {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phone, pin: p }),
      });
      const j = await r.json();
      if (j.ok) { window.location.assign(j.home); return; }
      setPin("");
      if (j.error === "locked") setMsg(`${t.lockedFor} ${j.minutes} ${t.minutes}.`);
      else if (j.error === "wrong") setMsg(`${t.wrongPin}${typeof j.left === "number" ? ` ${j.left} ${t.triesLeft}.` : ""}`);
      else if (j.error === "bad_input") { setMsg(t.badPhone); setStep("phone"); }
      else setMsg(t.serverError);
    } catch {
      setPin("");
      setMsg(t.offlineLogin);
    } finally {
      setBusy(false);
    }
  }

  const digit = (d: string) => {
    if (busy) return;
    setMsg(null);
    if (step === "phone") setPhone((p) => (p.length < 10 ? p + d : p));
    else if (pin.length < 4) {
      const n = pin + d;
      setPin(n);
      if (n.length === 4) void submit(n);
    }
  };
  const del = () => (step === "phone" ? setPhone((p) => p.slice(0, -1)) : setPin((p) => p.slice(0, -1)));

  return (
    <>
      <AppHeader />
      <main className="mx-auto flex max-w-md flex-col gap-5 p-5">
        <h1 className="text-3xl font-black">{t.login}</h1>
        {step === "phone" ? (
          <>
            <label className="text-xl font-bold" htmlFor="phone-display">{t.phone}</label>
            <output id="phone-display" data-testid="phone-display" className="flex min-h-16 items-center whitespace-nowrap rounded-xl border-4 border-ink px-4 text-[1.6rem] font-black">
              {fmtPhone(phone) || " "}
            </output>
          </>
        ) : (
          <>
            <button type="button" onClick={() => { setStep("phone"); setPin(""); setMsg(null); }} className="self-start text-lg font-bold underline">
              ← {fmtPhone(phone)} · {t.changePhone}
            </button>
            <span className="text-xl font-bold">{t.pin}</span>
            <div className="flex justify-center gap-4" data-testid="pin-dots" aria-live="polite">
              {[0, 1, 2, 3].map((i) => (
                <span key={i} className={`h-8 w-8 rounded-full border-4 border-ink ${i < pin.length ? "bg-ink" : "bg-white"}`} />
              ))}
            </div>
          </>
        )}
        {msg && <p role="alert" className="rounded-xl border-4 border-bad bg-red-50 p-3 text-lg font-bold text-bad">{msg}</p>}
        <Keypad onDigit={digit} onDelete={del} delLabel={t.del} />
        {step === "phone" && (
          <button type="button" disabled={phone.length !== 10} onClick={() => setStep("pin")}
            className="min-h-16 rounded-xl border-4 border-ink bg-safety text-xl font-black disabled:opacity-40">
            {t.next}
          </button>
        )}
        {busy && <p className="text-center text-lg">{t.loading}</p>}
      </main>
    </>
  );
}
