/**
 * Guards for the /setup page, which stays reachable while SETUP_TOKEN is set.
 * Fictional phones: the 555 area code (E2E tests) and the 555-0100…0199 range (demo data).
 */
export const isFictionalPhone = (e164: string) => /^\+1555\d{7}$/.test(e164) || /^\+1\d{3}55501\d{2}$/.test(e164);

type P = { phone: string; role: string; active: boolean };

/** "First Safety Manager" only works until a real (non-fictional) active admin exists. */
export function adminStepBlocked(profiles: P[]): string | null {
  return profiles.some((p) => p.active && p.role === "admin" && !isFictionalPhone(p.phone))
    ? "A Safety Manager login already exists. Add or reset people from People in the app."
    : null;
}

/** Demo data is refused once real people are in the system (it would mix fake records with real ones). */
export function demoStepBlocked(profiles: P[]): string | null {
  return profiles.some((p) => !isFictionalPhone(p.phone))
    ? "Real people are already in this system. Demo data is only for a test copy."
    : null;
}
