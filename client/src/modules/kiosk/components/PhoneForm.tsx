'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { t } from '../kiosk.messages';
import { digitsOnly, isMobile } from '../validation';

export interface PhoneFormProps {
  onSubmit: (values: { fullName: string; phone: string }) => void;
  onBack: () => void;
}

/** "I don't have a QR code": the server matches the mobile number against the interview sheet. */
export function PhoneForm({ onSubmit, onBack }: PhoneFormProps) {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [errors, setErrors] = useState<{ fullName?: string; phone?: string }>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const next: typeof errors = {};
    if (!fullName.trim()) next.fullName = t('phone.nameRequired');
    if (!isMobile(phone)) next.phone = t('phone.mobileInvalid');
    setErrors(next);
    if (next.fullName) return nameRef.current?.focus();
    if (next.phone) return phoneRef.current?.focus();
    onSubmit({ fullName: fullName.trim(), phone });
  }

  return (
    <form onSubmit={submit} noValidate className="flex w-full max-w-2xl flex-col gap-6" aria-labelledby="kiosk-phone">
      <h1 id="kiosk-phone" className="text-4xl font-semibold">
        {t('phone.title')}
      </h1>
      <Input
        ref={nameRef}
        size="xl"
        label={t('phone.fullName')}
        autoComplete="off"
        autoFocus
        value={fullName}
        onChange={(e) => setFullName(e.target.value)}
        error={errors.fullName}
      />
      <Input
        ref={phoneRef}
        size="xl"
        label={t('phone.mobile')}
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        value={phone}
        onChange={(e) => setPhone(digitsOnly(e.target.value))}
        error={errors.phone}
      />
      <div className="flex gap-4">
        <Button size="xl" variant="ghost" onClick={onBack}>
          {t('common.back')}
        </Button>
        <Button size="xl" type="submit" className="flex-1">
          {t('common.continue')}
        </Button>
      </div>
    </form>
  );
}
