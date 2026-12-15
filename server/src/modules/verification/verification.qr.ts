import QRCode from 'qrcode';
import { signInviteToken } from './verification.token';

const QR_OPTS = { errorCorrectionLevel: 'M' as const, margin: 2, width: 320 };

export async function generateInviteQr(
  candidate: { externalId: string; interviewDate: string },
  secret: string,
): Promise<{ token: string; pngDataUrl: string }> {
  const token = signInviteToken(
    { candidateExternalId: candidate.externalId, interviewDate: candidate.interviewDate },
    secret,
  );
  return { token, pngDataUrl: await QRCode.toDataURL(token, QR_OPTS) };
}

export async function inviteQrPng(token: string): Promise<Buffer> {
  return QRCode.toBuffer(token, { ...QR_OPTS, type: 'png' });
}

const csvCell = (v: unknown) => {
  const s = String(v ?? '');
  // A leading = + - @ would be run as a formula by Excel.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

export function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
}
