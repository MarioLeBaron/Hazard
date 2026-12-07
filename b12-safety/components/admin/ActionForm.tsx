"use client";
import { useActionState, useEffect, useRef, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/admin/actions";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

/** Form bound to a server action; shows the result (and a one-time PIN) right under it. */
export function ActionForm({ action, children, className = "", confirm, resetOnOk = false, pinLabel, testId }: {
  action: Action; children: ReactNode; className?: string; confirm?: string; resetOnOk?: boolean; pinLabel?: string; testId?: string;
}) {
  const [state, run] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (resetOnOk && state?.ok) ref.current?.reset(); }, [state, resetOnOk]);
  return (
    <form ref={ref} action={run} className={className} data-testid={testId}
      onSubmit={confirm ? (e) => { if (!window.confirm(confirm)) e.preventDefault(); } : undefined}>
      {children}
      {state?.err && <p role="alert" className="basis-full rounded-lg border-2 border-bad bg-red-50 px-3 py-2 font-bold text-bad" data-testid="form-error">{state.err}</p>}
      {state?.ok && !state.pin && <p role="status" className="basis-full font-bold text-ok" data-testid="form-ok">{state.ok}</p>}
      {state?.pin && (
        <div role="status" className="basis-full rounded-xl border-4 border-ink bg-safety p-3" data-testid="new-pin-box">
          {state.ok && <p className="font-bold">{state.ok}</p>}
          <p>{pinLabel}</p>
          <p className="text-4xl font-black tracking-[0.3em]" data-testid="new-pin">{state.pin}</p>
        </div>
      )}
    </form>
  );
}

export function Submit({ children, className = "", testId, name, value }: { children: ReactNode; className?: string; testId?: string; name?: string; value?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} data-testid={testId} name={name} value={value}
      className={`min-h-12 rounded-lg border-2 border-ink px-4 font-bold active:translate-y-0.5 disabled:opacity-50 ${className}`}>
      {pending ? "…" : children}
    </button>
  );
}
