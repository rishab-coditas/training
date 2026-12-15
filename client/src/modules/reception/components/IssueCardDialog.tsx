'use client';

import { useId, useState } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';

export interface IssueCardDialogProps {
  open: boolean;
  visitorName: string;
  cardCode: string;
  /** The server's reason (`409 NOT_ALLOWED_NOW` message). */
  reason: string;
  /** Resend the issue with `{ override: true, reason }`. */
  onOverride: (overrideReason: string) => void;
  onClose: () => void;
  busy?: boolean;
  error?: string | null;
}

/** Shown when the allocation rules refuse a card right now; reception may override with a reason. */
export function IssueCardDialog({
  open,
  visitorName,
  cardCode,
  reason,
  onOverride,
  onClose,
  busy,
  error,
}: IssueCardDialogProps) {
  const [overriding, setOverriding] = useState(false);
  const [overrideReason, setOverrideReason] = useState('');
  const reasonId = useId();

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Card ${cardCode} not issued to ${visitorName}`}
      footer={
        overriding ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button
              variant="danger"
              disabled={busy || overrideReason.trim() === ''}
              onClick={() => onOverride(overrideReason.trim())}
            >
              {busy ? 'Issuing…' : 'Confirm override'}
            </Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => setOverriding(true)}>
              Override
            </Button>
          </>
        )
      }
    >
      <p className="text-lg">{reason}</p>
      {overriding && (
        <div className="flex flex-col gap-1">
          <label htmlFor={reasonId} className="font-medium">
            Override reason (required, audited)
          </label>
          <textarea
            id={reasonId}
            autoFocus
            rows={3}
            value={overrideReason}
            onChange={(e) => setOverrideReason(e.target.value)}
            className="rounded-lg border border-slate-400 px-3 py-2 focus:outline-3 focus:outline-blue-600"
          />
        </div>
      )}
      {error && <Alert tone="error">{error}</Alert>}
    </Dialog>
  );
}
