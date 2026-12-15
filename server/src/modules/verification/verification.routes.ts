import { Router } from 'express';
import { z } from 'zod';
import { actorOf, parse, str, type Guard } from '../../lib/http';
import { NotFoundError } from '../../lib/errors';
import type { Clock } from '../../lib/types';
import { localDate } from '../../lib/time';
import { ID_TYPES, type VerificationService } from './verification.service';
import { inviteQrPng, toCsv } from './verification.qr';
import { buildZip } from '../../lib/zip';

interface InviteCandidate {
  id: string;
  externalId: string;
  fullName: string;
  email: string | null;
  interviewDate: Date;
  status: string;
}

export function createVerificationRouter(deps: {
  verification: VerificationService;
  candidates: {
    listForDate(ymd: string): Promise<InviteCandidate[]>;
    findByExternalId(externalId: string): Promise<InviteCandidate | null>;
  };
  settings: { getAll(): Promise<{ timezone: string }> };
  clock: Clock;
  guard: Guard;
}) {
  const { verification, guard } = deps;
  const r = Router();

  r.post('/qr', guard('KIOSK', 'RECEPTION'), async (req, res) => {
    const { token } = parse(z.object({ token: z.string().max(2000) }), req.body);
    const result = await verification.verifyQr(token, actorOf(req));
    // The kiosk only needs a first name and the candidate id; never phone or email.
    if (result.ok) {
      const c = result.candidate as unknown as InviteCandidate;
      res.json({
        ok: true,
        candidate: { id: c.id, externalId: c.externalId, firstName: c.fullName?.split(' ')[0] ?? '' },
      });
      return;
    }
    res.json(result);
  });

  r.post('/photo-id', guard('RECEPTION'), async (req, res) => {
    const body = parse(
      z.object({ candidateId: z.string().min(1), idType: z.enum(ID_TYPES), idLast4: z.string().min(4).max(40) }),
      req.body,
    );
    res.json(await verification.verifyPhotoId(body, actorOf(req)));
  });

  // CSV: one row per candidate, with the token and the URL of the QR image to put in the invite.
  r.get('/invites', guard('TA'), async (req, res) => {
    const { timezone } = await deps.settings.getAll();
    const date = parse(
      z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      str(req.query.date) ?? localDate(deps.clock.now(), timezone),
    );
    const list = (await deps.candidates.listForDate(date)).filter(
      (c) => c.status === 'SCHEDULED' || c.status === 'WALK_IN_APPROVED',
    );
    const rows = await Promise.all(
      list.map(async (c) => {
        const { token } = await verification.inviteFor(c);
        return [
          c.externalId,
          c.fullName,
          c.email ?? '',
          date,
          token,
          `/api/verification/invites/${encodeURIComponent(c.externalId)}.png`,
        ];
      }),
    );
    const csv = toCsv(['candidate_id', 'full_name', 'email', 'interview_date', 'qr_token', 'qr_image'], rows);
    res.setHeader('Cache-Control', 'no-store');
    if (str(req.query.format) === 'zip') {
      // invites.csv plus <candidate_id>.png for each candidate, to attach to the invite emails.
      const pngs = await Promise.all(
        rows.map(async (row) => ({
          name: `${String(row[0]).replace(/[^A-Za-z0-9._-]/g, '_')}.png`,
          data: await inviteQrPng(String(row[4])),
        })),
      );
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="invites-${date}.zip"`);
      res.send(buildZip([{ name: 'invites.csv', data: Buffer.from(csv, 'utf8') }, ...pngs]));
      return;
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="invites-${date}.csv"`);
    res.send(csv);
  });

  r.get('/invites/:externalId.png', guard('TA'), async (req, res) => {
    const c = await deps.candidates.findByExternalId(String(req.params.externalId));
    if (!c) throw new NotFoundError('Candidate not found');
    const { token } = await verification.inviteFor(c);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'no-store');
    res.send(await inviteQrPng(token));
  });

  return r;
}
