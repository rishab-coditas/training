import type { Classification, DeclaredPurpose } from './visitors.types';

interface KnownCandidate {
  id: string;
  status: string;
}

/**
 * Decides what kind of visitor this is. The TA sheet decides, not the visitor's own claim:
 * a verified QR or a phone match on today's sheet makes them a candidate whatever they tapped.
 */
export function classifyVisitor(
  input: {
    declaredPurpose: DeclaredPurpose;
    qrToken?: string;
    phone?: string;
    verifiedCandidate?: KnownCandidate | null;
  },
  lookup: KnownCandidate | null,
): Classification {
  const known = input.verifiedCandidate ?? lookup;
  if (known) {
    return {
      visitorType: 'CANDIDATE',
      kind: known.status === 'WALK_IN_APPROVED' ? 'WALK_IN_APPROVED' : 'SCHEDULED_CANDIDATE',
      candidateId: known.id,
    };
  }
  switch (input.declaredPurpose) {
    case 'INTERVIEW':
      return { visitorType: 'CANDIDATE', kind: 'WALK_IN_PENDING' };
    case 'DELIVERY':
    case 'VENDOR_WORK':
      return { visitorType: 'VENDOR', kind: 'VENDOR' };
    default:
      return { visitorType: 'OTHER', kind: 'OTHER' };
  }
}
