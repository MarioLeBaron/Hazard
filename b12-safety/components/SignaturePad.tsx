"use client";
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import SignaturePadLib from "signature_pad";

export type SignatureHandle = { toPng: () => string | null; clear: () => void };

/** Finger signature → PNG data URL. Thick line so gloved/rough signatures still show. */
export function SignaturePad({ ref, label, clearLabel, onChange }: { ref: Ref<SignatureHandle>; label: string; clearLabel: string; onChange?: (empty: boolean) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pad = useRef<SignaturePadLib | null>(null);
  const [empty, setEmpty] = useState(true);
  // Keep the latest callback without re-creating the pad (re-creating would wipe the signature).
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  useEffect(() => {
    const c = canvas.current!;
    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const data = pad.current?.toData();
      c.width = c.offsetWidth * ratio;
      c.height = c.offsetHeight * ratio;
      c.getContext("2d")!.scale(ratio, ratio);
      pad.current?.clear();
      if (data?.length) pad.current?.fromData(data);
    };
    pad.current = new SignaturePadLib(c, { minWidth: 1.5, maxWidth: 4, penColor: "#000", backgroundColor: "rgba(255,255,255,0)" });
    pad.current.addEventListener("endStroke", () => { setEmpty(false); onChangeRef.current?.(false); });
    resize();
    window.addEventListener("resize", resize);
    return () => { window.removeEventListener("resize", resize); pad.current?.off(); };
  }, []);

  useImperativeHandle(ref, () => ({
    toPng: () => (pad.current && !pad.current.isEmpty() ? pad.current.toDataURL("image/png") : null),
    clear: () => { pad.current?.clear(); setEmpty(true); onChangeRef.current?.(true); },
  }), []);

  return (
    <div className="flex flex-col gap-2">
      <div className="relative rounded-xl border-4 border-ink bg-white">
        <canvas ref={canvas} className="block h-56 w-full touch-none" aria-label={label} data-testid="signature-pad" />
        {empty && <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-xl text-neutral-400">{label}</span>}
        <span className="pointer-events-none absolute bottom-10 left-4 right-4 border-b-2 border-dashed border-neutral-400" />
      </div>
      <button type="button" onClick={() => { pad.current?.clear(); setEmpty(true); onChangeRef.current?.(true); }}
        className="min-h-16 self-start rounded-xl border-4 border-ink bg-white px-6 text-lg font-bold">{clearLabel}</button>
    </div>
  );
}
