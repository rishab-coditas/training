/**
 * Canonical phone form: digits only, with the Indian country code.
 *   "+91 98765 43210" → "919876543210",  "9876543210" → "919876543210",  "09876543210" → "919876543210"
 * Other international numbers (11–13 digits not starting with 0) are kept as digits.
 * Returns null when it can't be a phone number.
 */
export function normalisePhone(input: unknown): string | null {
  if (input === null || input === undefined) return null;
  const digits = String(input).replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 11 && digits.length <= 13) return digits;
  return null;
}

export const phoneLast4 = (phone: string | null | undefined) => (phone ? phone.slice(-4) : '');
