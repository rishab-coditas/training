// Masks personal data in audit details before they are stored. Never mutates its input.

const PHONE_LIKE = new Set(['phone', 'idnumber']);
const SECRET = new Set(['password', 'token']);

function maskLast4(v: unknown): string {
  const s = String(v).replace(/[^0-9A-Za-z]/g, '');
  return `******${s.slice(-4)}`;
}

function maskEmail(v: unknown): string {
  const s = String(v);
  const at = s.indexOf('@');
  if (at < 1) return '[REDACTED]';
  return `${s[0]}***${s.slice(at)}`;
}

export function redact<T>(value: T): T {
  if (Array.isArray(value)) return value.map((v) => redact(v)) as T;
  if (value === null || typeof value !== 'object' || value instanceof Date) return value;

  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value as Record<string, unknown>)) {
    const k = key.toLowerCase();
    if (v === null || v === undefined) out[key] = v;
    else if (SECRET.has(k)) out[key] = '[REDACTED]';
    else if (PHONE_LIKE.has(k)) out[key] = maskLast4(v);
    else if (k === 'email') out[key] = maskEmail(v);
    else out[key] = redact(v);
  }
  return out as T;
}
