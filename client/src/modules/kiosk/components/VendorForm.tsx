'use client';

import { useRef, useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { t } from '../kiosk.messages';
import type { DeclaredPurpose } from '../kiosk.types';
import { COMPANY_REQUIRED, digitsOnly, validateVisitor, visitorBody, type VisitorFormValues } from '../validation';

export interface VendorFormSubmit {
  declaredPurpose: Exclude<DeclaredPurpose, 'INTERVIEW'>;
  fullName: string;
  company?: string;
  hostName?: string;
  phone?: string;
}

export interface VendorFormProps {
  onSubmit: (values: VendorFormSubmit) => void;
  onBack: () => void;
}

const PURPOSES = (['DELIVERY', 'VENDOR_WORK', 'OTHER'] as const).map((value) => ({
  value,
  label: t(`vendor.purpose.${value}`),
}));

const EMPTY: VisitorFormValues = { fullName: '', declaredPurpose: '', company: '', hostName: '', phone: '' };

/** Delivery, vendor work or another visit. */
export function VendorForm({ onSubmit, onBack }: VendorFormProps) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const nameRef = useRef<HTMLInputElement>(null);
  const purposeRef = useRef<HTMLSelectElement>(null);
  const companyRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);

  const set = (field: keyof VisitorFormValues) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
  const companyRequired = values.declaredPurpose !== '' && COMPANY_REQUIRED.includes(values.declaredPurpose);

  function submit(e: FormEvent) {
    e.preventDefault();
    const found = validateVisitor(values);
    const next: Record<string, string> = {};
    if (found.fullName) next.fullName = t('vendor.nameRequired');
    if (found.declaredPurpose) next.declaredPurpose = t('vendor.purposeRequired');
    if (found.company) next.company = t('vendor.companyRequired');
    if (found.phone) next.phone = t('vendor.mobileInvalid');
    setErrors(next);
    if (next.fullName) return nameRef.current?.focus();
    if (next.declaredPurpose) return purposeRef.current?.focus();
    if (next.company) return companyRef.current?.focus();
    if (next.phone) return phoneRef.current?.focus();
    onSubmit({
      declaredPurpose: values.declaredPurpose as VendorFormSubmit['declaredPurpose'],
      ...visitorBody(values),
    });
  }

  return (
    <form onSubmit={submit} noValidate className="flex w-full max-w-2xl flex-col gap-5" aria-labelledby="kiosk-vendor">
      <h1 id="kiosk-vendor" className="text-4xl font-semibold">
        {t('vendor.title')}
      </h1>
      <Input
        ref={nameRef}
        size="xl"
        label={t('vendor.name')}
        autoComplete="off"
        autoFocus
        value={values.fullName}
        onChange={(e) => set('fullName')(e.target.value)}
        error={errors.fullName}
      />
      <Select
        ref={purposeRef}
        size="xl"
        label={t('vendor.purpose')}
        placeholder={t('vendor.purposePlaceholder')}
        options={PURPOSES}
        value={values.declaredPurpose}
        onChange={(e) => set('declaredPurpose')(e.target.value)}
        error={errors.declaredPurpose}
      />
      <Input
        ref={companyRef}
        size="xl"
        label={companyRequired ? t('vendor.company') : `${t('vendor.company')} (optional)`}
        autoComplete="off"
        value={values.company}
        onChange={(e) => set('company')(e.target.value)}
        error={errors.company}
      />
      <Input
        size="xl"
        label={t('vendor.host')}
        autoComplete="off"
        value={values.hostName}
        onChange={(e) => set('hostName')(e.target.value)}
      />
      <Input
        ref={phoneRef}
        size="xl"
        label={t('vendor.mobile')}
        type="tel"
        inputMode="numeric"
        autoComplete="off"
        value={values.phone}
        onChange={(e) => set('phone')(digitsOnly(e.target.value))}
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
