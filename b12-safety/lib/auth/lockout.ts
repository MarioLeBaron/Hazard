/** D2: 5 wrong PINs in a row → locked 15 minutes. Pure logic, unit-tested. */
export const MAX_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;

export type PinState = { failed_attempts: number; locked_until: string | null };

export function isLocked(s: PinState, now: Date): boolean {
  return !!s.locked_until && new Date(s.locked_until).getTime() > now.getTime();
}

/** New state after one attempt. A lock that has expired starts a fresh count. */
export function afterAttempt(s: PinState, ok: boolean, now: Date): PinState {
  if (ok) return { failed_attempts: 0, locked_until: null };
  const expired = !!s.locked_until && !isLocked(s, now);
  const failed = (expired ? 0 : s.failed_attempts) + 1;
  if (failed >= MAX_ATTEMPTS) {
    return { failed_attempts: failed, locked_until: new Date(now.getTime() + LOCK_MINUTES * 60_000).toISOString() };
  }
  return { failed_attempts: failed, locked_until: expired ? null : s.locked_until };
}

export function minutesLeft(s: PinState, now: Date): number {
  if (!isLocked(s, now)) return 0;
  return Math.ceil((new Date(s.locked_until!).getTime() - now.getTime()) / 60_000);
}
