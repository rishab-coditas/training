import { expectedStayHours, maxCandidateSlotsPerHour, survival, type CapacityParams } from '@vr/shared';

export interface CapacityPreviewProps {
  /** Fractions 0–1. */
  passRates: CapacityParams['passRates'];
  timeInside: CapacityParams['timeInsideIfLeavingAfterHours'];
  totalCards: number;
  otherVisitorBuffer: number;
}

/** "2.98" for 2.9749999999999996: trims float noise before rounding. */
const formatHours = (h: number) => Number(h.toPrecision(10)).toFixed(2);
const formatPct = (f: number) => `${Math.round(Number((f * 100).toPrecision(10)))}%`;

/**
 * Live preview of the booking cap. All maths comes from `@vr/shared`, the same code the
 * server allocation engine runs, so the preview and the server cannot disagree.
 */
export function CapacityPreview({ passRates, timeInside, totalCards, otherVisitorBuffer }: CapacityPreviewProps) {
  const params: CapacityParams = { passRates, timeInsideIfLeavingAfterHours: timeInside };
  const stay = expectedStayHours(params);
  const slots = maxCandidateSlotsPerHour(totalCards, { ...params, otherVisitorBuffer });
  const checkpoints = [1, 2, 3, 4, 5, 6, 7];

  return (
    <aside aria-label="Capacity preview" className="rounded-lg border border-sky-200 bg-sky-50 p-4 text-sky-950">
      <p className="font-medium">
        Expected stay ≈ {formatHours(stay)} h → max {slots} new candidates/hour
      </p>
      <p className="mt-1 text-sm text-sky-900">
        Candidate budget: {Math.max(0, totalCards - otherVisitorBuffer)} of {totalCards} cards.
      </p>
      <p className="mt-2 text-xs text-sky-900">Share of candidates still inside after:</p>
      <ul className="mt-1 flex flex-wrap gap-2 text-xs">
        {checkpoints.map((h) => (
          <li key={h} className="rounded bg-white px-2 py-0.5">
            {h} h: {formatPct(survival(h, params))}
          </li>
        ))}
      </ul>
    </aside>
  );
}
