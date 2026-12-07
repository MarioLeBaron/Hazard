/** Normalize a typed phone number to E.164. Accepts US 10-digit, 11-digit starting with 1, or +E.164. */
export function normalizePhone(input: string): string | null {
  const trimmed = input.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (trimmed.startsWith("+")) return /^[1-9]\d{7,14}$/.test(digits) ? `+${digits}` : null;
  if (digits.length === 10) return `+1${digits}`;
  if (digits.length === 11 && digits.startsWith("1")) return `+${digits}`;
  return null;
}

/**
 * Workers log in with phone + PIN, but Supabase Auth users need an identifier.
 * We give each user a synthetic, never-emailed address derived from the phone.
 */
export function phoneToAuthEmail(e164: string, domain = process.env.AUTH_EMAIL_DOMAIN || "phone.b12safety.invalid"): string {
  return `p${e164.replace(/\D/g, "")}@${domain}`;
}

export const isValidPin = (pin: string) => /^\d{4}$/.test(pin);
