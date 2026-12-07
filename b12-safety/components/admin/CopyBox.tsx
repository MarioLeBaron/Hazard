"use client";
import { useState } from "react";

/** Read-only message with Copy + Open WhatsApp (wa.me lets them pick the group). */
export function CopyBox({ text, copyLabel, copiedLabel, waLabel }: { text: string; copyLabel: string; copiedLabel: string; waLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex flex-col gap-2">
      <textarea readOnly value={text} rows={Math.min(40, text.split("\n").reduce((n, l) => n + Math.max(1, Math.ceil(l.length / 28)), 1))} data-testid="whatsapp-text"
        className="w-full rounded-lg border-2 border-ink p-3 font-mono text-sm" onFocus={(e) => e.currentTarget.select()} />
      <div className="flex flex-wrap gap-2">
        <button type="button" data-testid="copy-whatsapp"
          onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch {} }}
          className="min-h-12 rounded-lg border-2 border-ink bg-safety px-4 font-bold">{copied ? copiedLabel : copyLabel}</button>
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"
          className="flex min-h-12 items-center rounded-lg border-2 border-ink bg-ok px-4 font-bold text-white">{waLabel}</a>
      </div>
    </div>
  );
}
