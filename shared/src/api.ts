/**
 * The HTTP request contract: one zod schema per request body or query string.
 *
 * The server validates with these schemas (`parse(schema, req.body)`), and the client types the
 * bodies it sends with the matching `…Body` type. A change here breaks the build on whichever
 * side no longer agrees, so the two can't drift apart. Response shapes are not in here yet.
 */
import { z } from 'zod';
import { ROLES, ROUND_TYPES, VISITOR_TYPES } from './types';

export const ID_TYPES = ['AADHAAR', 'PAN', 'PASSPORT', 'DRIVING_LICENCE', 'OTHER'] as const;
export type IdType = (typeof ID_TYPES)[number];

export const DECLARED_PURPOSES = ['INTERVIEW', 'DELIVERY', 'VENDOR_WORK', 'OTHER'] as const;
export type DeclaredPurpose = (typeof DECLARED_PURPOSES)[number];

const cardCode = z.string().trim().min(1).max(32);

// auth
export const loginBody = z.object({ email: z.string().min(1), password: z.string().min(1) });
export const createUserBody = z.object({
  name: z.string().trim().min(1),
  email: z.email(),
  role: z.enum(ROLES),
  password: z.string().min(12),
});
export const updateUserBody = z.object({
  name: z.string().trim().min(1).optional(),
  role: z.enum(ROLES).optional(),
  active: z.boolean().optional(),
  password: z.string().min(12).optional(),
});

// audit
export const auditQuery = z.object({
  from: z.coerce.date().optional(),
  to: z.coerce.date().optional(),
  actorId: z.string().optional(),
  action: z.string().optional(),
  entityType: z.string().optional(),
  entityId: z.string().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().optional(),
});

// settings: the patch is checked key by key against the settings schema on the server.
export const settingsPatchBody = z.record(z.string(), z.unknown());

// cards
export const registerCardBody = z.object({ code: cardCode, label: z.string().max(64).optional() });

// allocation
export const bookingCheckBody = z.object({ proposedArrival: z.coerce.date() });

// interviews
export const walkInRoundsSchema = z
  .array(
    z.object({
      roundType: z.enum(ROUND_TYPES),
      scheduledStart: z.coerce.date(),
      scheduledEnd: z.coerce.date(),
      panel: z.string().trim().max(80).nullish(),
    }),
  )
  .min(1)
  .max(4);
export const roundResultBody = z.object({
  result: z.enum(['PASS', 'REJECT', 'HOLD']),
  note: z.string().max(500).optional(),
});
export const walkInRequestBody = z.object({
  fullName: z.string().trim().min(1).max(120),
  phone: z.string().min(6).max(20),
  email: z.email().nullish(),
  position: z.string().max(120).optional(),
  visitId: z.uuid(),
});
export const approveWalkInBody = z.object({ rounds: walkInRoundsSchema });
export const reasonBody = z.object({ reason: z.string().trim().min(1).max(300) });

// verification
export const verifyQrBody = z.object({ token: z.string().max(2000) });
export const verifyPhotoIdBody = z.object({
  candidateId: z.string().min(1),
  idType: z.enum(ID_TYPES),
  idLast4: z.string().min(4).max(40),
});
export const inviteDateQuery = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

// visitors
export const checkInBody = z.object({
  declaredPurpose: z.enum(DECLARED_PURPOSES),
  fullName: z.string().trim().max(120).optional(),
  qrToken: z.string().max(2000).optional(),
  phone: z.string().max(20).optional(),
  email: z.email().optional(),
  company: z.string().max(120).optional(),
  purpose: z.string().max(200).optional(),
  hostName: z.string().max(120).optional(),
  position: z.string().max(120).optional(),
});
export const issueCardBody = z.object({
  cardCode,
  override: z.boolean().optional(),
  reason: z.string().max(300).optional(),
});
export const checkOutBody = z.object({ cardCode });
export const visitPhotoIdBody = verifyPhotoIdBody.omit({ candidateId: true });
export const backfillBody = z.object({
  entries: z
    .array(
      z.object({
        fullName: z.string().trim().min(1).max(120),
        phone: z.string().max(20).nullish(),
        visitorType: z.enum(VISITOR_TYPES),
        cardCode,
        checkedInAt: z.coerce.date(),
        checkedOutAt: z.coerce.date().nullish(),
      }),
    )
    .min(1)
    .max(500),
});

/** What the client sends (before the server coerces dates and trims strings). */
export type LoginBody = z.input<typeof loginBody>;
export type CreateUserBody = z.input<typeof createUserBody>;
export type UpdateUserBody = z.input<typeof updateUserBody>;
export type AuditQuery = z.input<typeof auditQuery>;
export type RegisterCardBody = z.input<typeof registerCardBody>;
export type BookingCheckBody = z.input<typeof bookingCheckBody>;
export type RoundResultBody = z.input<typeof roundResultBody>;
export type WalkInRequestBody = z.input<typeof walkInRequestBody>;
export type ApproveWalkInBody = z.input<typeof approveWalkInBody>;
export type ReasonBody = z.input<typeof reasonBody>;
export type VerifyQrBody = z.input<typeof verifyQrBody>;
export type CheckInBody = z.input<typeof checkInBody>;
export type IssueCardBody = z.input<typeof issueCardBody>;
export type CheckOutBody = z.input<typeof checkOutBody>;
export type VisitPhotoIdBody = z.input<typeof visitPhotoIdBody>;
export type BackfillBody = z.input<typeof backfillBody>;
