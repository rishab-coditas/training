'use client';

import { useRef, useState } from 'react';
import { useIdleReset } from '../hooks/useIdleReset';
import { resultMessage, t, tooManyAttemptsMessage, type ResultMessage } from '../kiosk.messages';
import type { CheckInRequest, KioskApi } from '../kiosk.types';
import { PhoneForm } from './PhoneForm';
import { ResultScreen } from './ResultScreen';
import { ScanScreen } from './ScanScreen';
import { VendorForm } from './VendorForm';
import { WelcomeScreen } from './WelcomeScreen';

export type KioskScreen = 'welcome' | 'scan' | 'phone' | 'vendor' | 'submitting' | 'result' | 'error';

/** Idle time before going back to Welcome (spec R6, R7). `null` = no reset. */
export const IDLE_TIMEOUT_MS: Record<KioskScreen, number | null> = {
  welcome: null,
  scan: 30_000,
  phone: 30_000,
  vendor: 30_000,
  submitting: 30_000,
  result: 20_000,
  error: 20_000,
};

export interface KioskFlowProps {
  api: KioskApi;
  companyName?: string;
}

/**
 * The self-service check-in state machine. It registers the visitor and tells them what happens
 * next; it never hands out cards. Entered values live only in component state and are dropped on reset.
 */
export function KioskFlow({ api, companyName }: KioskFlowProps) {
  const [screen, setScreen] = useState<KioskScreen>('welcome');
  const [result, setResult] = useState<ResultMessage | null>(null);
  // Bumped on every reset so a late server answer for an abandoned check-in is ignored.
  const requestId = useRef(0);

  function reset() {
    requestId.current += 1;
    setResult(null);
    setScreen('welcome');
  }

  useIdleReset(IDLE_TIMEOUT_MS[screen], reset, screen);

  async function checkIn(body: Omit<CheckInRequest, 'channel'>) {
    const id = ++requestId.current;
    setScreen('submitting');
    try {
      const res = await api.checkIn({ channel: 'KIOSK', ...body });
      if (id !== requestId.current) return;
      setResult(resultMessage(res.decision, res.waitEstimateMinutes, res.queuePosition));
      setScreen('result');
    } catch (err) {
      if (id !== requestId.current) return;
      if ((err as { code?: unknown } | null)?.code === 'TOO_MANY_ATTEMPTS') {
        setResult(tooManyAttemptsMessage());
        setScreen('result');
      } else {
        // Never show the technical message to a visitor.
        setScreen('error');
      }
    }
  }

  switch (screen) {
    case 'welcome':
      return (
        <WelcomeScreen
          companyName={companyName}
          onInterview={() => setScreen('scan')}
          onOther={() => setScreen('vendor')}
        />
      );
    case 'scan':
      return (
        <ScanScreen
          onScan={(qrToken) => checkIn({ declaredPurpose: 'INTERVIEW', qrToken })}
          onNoQr={() => setScreen('phone')}
          onBack={reset}
        />
      );
    case 'phone':
      return <PhoneForm onSubmit={(values) => checkIn({ declaredPurpose: 'INTERVIEW', ...values })} onBack={reset} />;
    case 'vendor':
      return <VendorForm onSubmit={(values) => checkIn(values)} onBack={reset} />;
    case 'submitting':
      return (
        <p role="status" className="text-3xl">
          {t('common.submitting')}
        </p>
      );
    case 'result':
      return <ResultScreen message={result ?? tooManyAttemptsMessage()} onDone={reset} />;
    case 'error':
      return <ResultScreen tone="error" message={{ title: t('error.generic') }} onDone={reset} />;
  }
}
