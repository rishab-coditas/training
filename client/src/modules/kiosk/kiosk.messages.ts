// Kiosk copy, keyed so a Hindi table can be added later (phase 2) without touching components.

export type KioskLocale = 'en';

export const KIOSK_MESSAGES = {
  en: {
    'welcome.title': 'Welcome',
    'welcome.subtitle': 'Please tell us why you are here today.',
    'welcome.interview': "I'm here for an interview",
    'welcome.other': 'Delivery / vendor / other',

    'scan.title': 'Scan the QR code from your interview invite',
    'scan.help': 'Hold the QR code under the scanner.',
    'scan.inputLabel': 'QR code',
    'scan.noQr': "I don't have a QR code",

    'phone.title': 'Tell us who you are',
    'phone.fullName': 'Full name',
    'phone.mobile': 'Mobile number',
    'phone.nameRequired': 'Please enter your full name.',
    'phone.mobileInvalid': 'Please enter a 10-digit mobile number.',

    'vendor.title': 'Tell us about your visit',
    'vendor.name': 'Name',
    'vendor.company': 'Company',
    'vendor.purpose': 'Purpose',
    'vendor.purposePlaceholder': 'Choose one',
    'vendor.purpose.DELIVERY': 'Delivery',
    'vendor.purpose.VENDOR_WORK': 'Vendor work',
    'vendor.purpose.OTHER': 'Other',
    'vendor.host': 'Person to meet (optional)',
    'vendor.mobile': 'Mobile (optional)',
    'vendor.nameRequired': 'Please enter your name.',
    'vendor.companyRequired': 'Please enter your company name.',
    'vendor.purposeRequired': 'Please choose the purpose of your visit.',
    'vendor.mobileInvalid': 'Please enter a 10-digit mobile number, or leave it empty.',

    'common.continue': 'Continue',
    'common.back': 'Back',
    'common.done': 'Done',
    'common.submitting': 'Please wait…',

    'result.issue.title': 'Please collect your card at reception',
    'result.issue.detail': 'Your token number is #{position}',
    'result.wait.title': 'All visitor cards are in use',
    'result.wait.detailEstimate': 'Estimated wait: about {minutes} minutes. Please take a seat.',
    'result.wait.detailEstimateOne': 'Estimated wait: about 1 minute. Please take a seat.',
    'result.wait.detailNoEstimate': 'Please take a seat. Reception will call you.',
    'result.verify.title': 'Please see reception',
    'result.verify.detail': 'Please show a photo ID to confirm your interview.',
    'result.awaitApproval.title': 'Welcome! Please take a seat',
    'result.awaitApproval.detail': "We're confirming your interview with the HR team.",
    'result.seeReception.title': 'Please see reception',

    'error.generic': 'Something went wrong. Please see reception.',
  },
} as const;

export type KioskMessageKey = keyof (typeof KIOSK_MESSAGES)['en'];

/** Looks up a message and fills `{name}` placeholders. */
export function t(
  key: KioskMessageKey,
  params: Record<string, string | number> = {},
  locale: KioskLocale = 'en',
): string {
  const template: string = KIOSK_MESSAGES[locale][key];
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

export interface ResultMessage {
  title: string;
  detail?: string;
}

/** Text for the Result screen, from the check-in decision (spec R5). */
export function resultMessage(
  decision: { action: string },
  waitEstimateMinutes: number | null | undefined,
  queuePosition: number | null | undefined,
): ResultMessage {
  switch (decision.action) {
    case 'ISSUE':
      return {
        title: t('result.issue.title'),
        detail: queuePosition != null ? t('result.issue.detail', { position: queuePosition }) : undefined,
      };
    case 'WAIT': {
      if (waitEstimateMinutes == null)
        return { title: t('result.wait.title'), detail: t('result.wait.detailNoEstimate') };
      const minutes = Math.max(1, Math.round(waitEstimateMinutes));
      return {
        title: t('result.wait.title'),
        detail: minutes === 1 ? t('result.wait.detailEstimateOne') : t('result.wait.detailEstimate', { minutes }),
      };
    }
    case 'VERIFY':
      return { title: t('result.verify.title'), detail: t('result.verify.detail') };
    case 'AWAIT_APPROVAL':
      return { title: t('result.awaitApproval.title'), detail: t('result.awaitApproval.detail') };
    default:
      return { title: t('result.seeReception.title') };
  }
}

/** Result for a check-in the server refused with `TOO_MANY_ATTEMPTS` (spec R5). */
export function tooManyAttemptsMessage(): ResultMessage {
  return { title: t('result.seeReception.title') };
}
