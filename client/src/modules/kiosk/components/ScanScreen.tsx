'use client';

import { useEffect, useId, useRef, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { t } from '../kiosk.messages';

export interface ScanScreenProps {
  /** Called with the trimmed scanner input when Enter arrives. */
  onScan: (qrToken: string) => void;
  onNoQr: () => void;
  onBack: () => void;
}

/**
 * Waits for a USB/Bluetooth scanner (a keyboard that types the token and Enter).
 * The input is visually hidden and masked so the token never shows on screen.
 */
export function ScanScreen({ onScan, onNoQr, onBack }: ScanScreenProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const value = e.currentTarget.value.trim();
    e.currentTarget.value = '';
    if (value) onScan(value);
  }

  return (
    <section className="flex w-full max-w-2xl flex-col items-center gap-8 text-center" aria-labelledby="kiosk-scan">
      <h1 id="kiosk-scan" className="text-4xl font-semibold">
        {t('scan.title')}
      </h1>
      <div
        aria-hidden="true"
        className="flex size-56 items-center justify-center rounded-2xl border-4 border-dashed border-blue-700 text-7xl"
        onClick={() => inputRef.current?.focus()}
      >
        ▣
      </div>
      <p className="text-slate-700">{t('scan.help')}</p>
      <label htmlFor={inputId} className="sr-only">
        {t('scan.inputLabel')}
      </label>
      <input
        ref={inputRef}
        id={inputId}
        type="password"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        className="sr-only"
        onKeyDown={onKeyDown}
        onBlur={(e) => {
          // Keep listening for the scanner when focus drops to the page (a tap on empty space),
          // but never steal focus from a button the visitor moved to.
          if (!e.relatedTarget) setTimeout(() => inputRef.current?.focus(), 0);
        }}
      />
      <div className="flex w-full flex-col gap-4">
        <Button size="xl" variant="secondary" className="w-full border-2" onClick={onNoQr}>
          {t('scan.noQr')}
        </Button>
        <Button size="xl" variant="ghost" className="w-full" onClick={onBack}>
          {t('common.back')}
        </Button>
      </div>
    </section>
  );
}
