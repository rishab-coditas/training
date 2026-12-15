'use client';

import { useState } from 'react';
import type { IdType } from '@vr/shared';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import type { PhotoIdInput } from '../reception.types';

export const ID_TYPES = [
  { value: 'AADHAAR', label: 'Aadhaar' },
  { value: 'PAN', label: 'PAN' },
  { value: 'PASSPORT', label: 'Passport' },
  { value: 'DRIVING_LICENCE', label: 'Driving licence' },
  { value: 'OTHER', label: 'Other' },
] as const satisfies readonly { value: IdType; label: string }[];

/** Letters and digits only, upper-cased, at most 4. Only the last 4 characters are ever stored. */
export const sanitiseLast4 = (raw: string) =>
  raw
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4);

export interface PhotoIdDialogProps {
  open: boolean;
  onSubmit: (input: PhotoIdInput) => void;
  onClose: () => void;
  visitorName?: string;
  busy?: boolean;
  error?: string | null;
}

/** Photo-ID check for a VERIFY row (candidate without a valid QR). */
export function PhotoIdDialog({ open, onSubmit, onClose, visitorName, busy, error }: PhotoIdDialogProps) {
  const [idType, setIdType] = useState<IdType | ''>('');
  const [idLast4, setIdLast4] = useState('');
  const ready = idType !== '' && idLast4.length === 4 && !busy;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={visitorName ? `Check photo ID: ${visitorName}` : 'Check photo ID'}
      description="Compare the photo with the visitor, then enter the last 4 characters of the ID number."
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) onSubmit({ idType, idLast4 });
        }}
      >
        <Select
          label="ID type"
          placeholder="Choose…"
          options={ID_TYPES}
          value={idType}
          onChange={(e) => setIdType(e.target.value as IdType)}
        />
        <Input
          label="Last 4 characters"
          autoComplete="off"
          maxLength={4}
          value={idLast4}
          onChange={(e) => setIdLast4(sanitiseLast4(e.target.value))}
          className="font-mono uppercase"
        />
        {error && <Alert tone="error">{error}</Alert>}
        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={!ready}>
            {busy ? 'Checking…' : 'Verify'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
