'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import type { CheckInRequest, CheckInResponse } from '@/modules/kiosk/kiosk.types';
import {
  COMPANY_REQUIRED,
  digitsOnly,
  validateVisitor,
  visitorBody,
  type VisitorFormValues,
} from '@/modules/kiosk/validation';
import { staffErrorMessage } from '../reception.types';
import { statusLabel } from './QueueList';

export interface RegisterVisitorFormProps {
  /** `POST /api/visits/check-in` with `channel: 'RECEPTION'`. */
  onSubmit: (body: CheckInRequest) => Promise<CheckInResponse>;
  /** Called after a successful registration. */
  onRegistered?: (res: CheckInResponse) => void;
}

const PURPOSES = [
  { value: 'INTERVIEW', label: 'Interview' },
  { value: 'DELIVERY', label: 'Delivery' },
  { value: 'VENDOR_WORK', label: 'Vendor work' },
  { value: 'OTHER', label: 'Other' },
];

const EMPTY: VisitorFormValues = { fullName: '', declaredPurpose: '', company: '', hostName: '', phone: '' };

/** Register a visitor at the desk: the kiosk vendor fields plus "Interview". */
export function RegisterVisitorForm({ onSubmit, onRegistered }: RegisterVisitorFormProps) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const purposeRef = useRef<HTMLSelectElement>(null);
  const companyRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  const set = (field: keyof VisitorFormValues, value: string) => setValues((v) => ({ ...v, [field]: value }));
  const isInterview = values.declaredPurpose === 'INTERVIEW';
  const companyRequired = values.declaredPurpose !== '' && COMPANY_REQUIRED.includes(values.declaredPurpose);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateVisitor(values);
    const next: Record<string, string> = {};
    if (found.fullName) next.fullName = 'Enter the visitor’s name.';
    if (found.declaredPurpose) next.declaredPurpose = 'Choose the purpose of the visit.';
    if (found.company) next.company = 'Company is required for deliveries and vendor work.';
    if (found.phone) next.phone = 'Enter a 10-digit mobile number.';
    setErrors(next);
    if (next.fullName) return nameRef.current?.focus();
    if (next.declaredPurpose) return purposeRef.current?.focus();
    if (next.company) return companyRef.current?.focus();
    if (next.phone) return phoneRef.current?.focus();

    setBusy(true);
    setOutcome(null);
    try {
      const res = await onSubmit({
        channel: 'RECEPTION',
        declaredPurpose: values.declaredPurpose as CheckInRequest['declaredPurpose'],
        ...visitorBody(values),
      });
      const position = res.queuePosition != null ? ` · queue #${res.queuePosition}` : '';
      setOutcome({
        tone: 'success',
        text: `${values.fullName.trim()} registered: ${statusLabel({ decision: res.decision, waitEstimateMinutes: res.waitEstimateMinutes })}${position}`,
      });
      setValues(EMPTY);
      onRegistered?.(res);
      nameRef.current?.focus();
    } catch (err) {
      setOutcome({ tone: 'error', text: staffErrorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {outcome && (
        <Alert tone={outcome.tone} role={outcome.tone === 'error' ? 'alert' : 'status'}>
          {outcome.text}
        </Alert>
      )}
      <Input
        ref={nameRef}
        label="Name"
        autoComplete="off"
        value={values.fullName}
        onChange={(e) => set('fullName', e.target.value)}
        error={errors.fullName}
      />
      <Select
        ref={purposeRef}
        label="Purpose"
        placeholder="Choose…"
        options={PURPOSES}
        value={values.declaredPurpose}
        onChange={(e) => set('declaredPurpose', e.target.value)}
        error={errors.declaredPurpose}
      />
      <Input
        ref={companyRef}
        label={companyRequired ? 'Company' : 'Company (optional)'}
        autoComplete="off"
        value={values.company}
        onChange={(e) => set('company', e.target.value)}
        error={errors.company}
      />
      <Input
        label="Person to meet (optional)"
        autoComplete="off"
        value={values.hostName}
        onChange={(e) => set('hostName', e.target.value)}
      />
      <Input
        ref={phoneRef}
        label="Mobile (optional)"
        hint={isInterview ? 'For candidates: used to find them on today’s interview sheet.' : undefined}
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        value={values.phone}
        onChange={(e) => set('phone', digitsOnly(e.target.value))}
        error={errors.phone}
      />
      <div className="flex justify-end">
        <Button type="submit" disabled={busy}>
          {busy ? 'Registering…' : 'Register visitor'}
        </Button>
      </div>
    </form>
  );
}
