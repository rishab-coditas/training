import type { DeclaredPurpose } from './kiosk.types';

/** Keeps digits only, at most 10. */
export const digitsOnly = (value: string) => value.replace(/\D/g, '').slice(0, 10);

export const isMobile = (value: string) => /^\d{10}$/.test(value);

export const COMPANY_REQUIRED: readonly DeclaredPurpose[] = ['DELIVERY', 'VENDOR_WORK'];

export interface VisitorFormValues {
  fullName: string;
  declaredPurpose: DeclaredPurpose | '';
  company: string;
  hostName: string;
  phone: string;
}

export type VisitorFormErrors = Partial<Record<keyof VisitorFormValues, 'required' | 'invalid'>>;

/** Rules shared by the kiosk vendor form and reception's register form. */
export function validateVisitor(values: VisitorFormValues): VisitorFormErrors {
  const errors: VisitorFormErrors = {};
  if (!values.fullName.trim()) errors.fullName = 'required';
  if (!values.declaredPurpose) errors.declaredPurpose = 'required';
  if (values.declaredPurpose && COMPANY_REQUIRED.includes(values.declaredPurpose) && !values.company.trim()) {
    errors.company = 'required';
  }
  if (values.phone && !isMobile(values.phone)) errors.phone = 'invalid';
  return errors;
}

/** The optional fields of a check-in body, leaving out empty values. */
export function visitorBody(values: VisitorFormValues) {
  return {
    fullName: values.fullName.trim(),
    ...(values.company.trim() ? { company: values.company.trim() } : {}),
    ...(values.hostName.trim() ? { hostName: values.hostName.trim() } : {}),
    ...(values.phone ? { phone: values.phone } : {}),
  };
}
