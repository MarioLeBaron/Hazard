"use client";
import { useState } from "react";

export function SetupForm() {
  const [token, setToken] = useState("");
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function run(step: "content" | "demo") {
    setBusy(true);
    setLog((l) => [...l, `▶ ${step}…`]);
    try {
      const r = await fetch("/api/setup", {
        method: "POST",
        headers: { "content-type": "application/json", "x-setup-token": token },
        body: JSON.stringify({ step }),
      });
      const j = await r.json();
      setLog((l) => [...l, j.ok ? `✔ ${step}: ${JSON.stringify(j.result)}` : `✖ ${step}: ${j.error}`]);
    } catch (e) {
      setLog((l) => [...l, `✖ ${step}: ${(e as Error).message}`]);
    } finally {
      setBusy(false);
    }
  }

  const btn = "min-h-16 w-full rounded-xl border-4 border-ink text-xl font-bold disabled:opacity-40";
  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-lg font-bold">
        Setup token (SETUP_TOKEN)
        <input type="password" value={token} onChange={(e) => setToken(e.target.value)}
          className="min-h-16 rounded-xl border-4 border-ink px-3 text-xl" autoComplete="off" />
      </label>
      <button className={`${btn} bg-safety`} disabled={busy || !token} onClick={() => run("content")}>1. Load 52 talks</button>
      <button className={`${btn} bg-white`} disabled={busy || !token} onClick={() => run("demo")}>2. Load demo data (testing only)</button>
      <pre className="min-h-24 whitespace-pre-wrap rounded-xl bg-ink p-3 text-sm text-safety">{log.join("\n") || "…"}</pre>
    </div>
  );
}
